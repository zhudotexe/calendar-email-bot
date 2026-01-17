/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */
import { EmailMessage } from 'cloudflare:email';
import { createEvent } from 'ics';
import { createMimeMessage } from 'mimetext';
import PostalMime from 'postal-mime';
import { ALLOWLIST } from './allowlist';
import { CAL_JSON_SCHEMA, CalEventType } from './calJSONSchema';


export default {
	async email(message, env, ctx) {
		// only allow emails from known addresses
		if (ALLOWLIST.indexOf(message.from) == -1) {
			message.setReject(`${message.from} is not allowed to use this service`);
			return;
		}

		// parse the email
		const email = await PostalMime.parse(message.raw);
		console.log('Subject:', email.subject);
		console.log('Text:', email.text);
		const cleanText = email.text?.replace(/<https?:\/\/([-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6})(.*)>/g, '[URL: $1]');
		console.log('Clean Text:', cleanText);

		// make an LLM call to extract events
		const today = new Date();
		const formattedDate = today.toLocaleDateString('en-US', {
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
		const prompt = [
			{
				role: 'system',
				content: `You are a calendar assistant. The current date is ${formattedDate}. If an event's duration cannot be determined, use one hour as a default.`
			},
			{
				role: 'user',
				content: `<email>\n<subject>${email.subject}</subject>\n<content>\n${cleanText}\n</content>\n</email>\n` +
					'Please extract all calendar events from this email. Output a list of JSON objects only in the format ```[{"title": "...", "start": "YYYY-MM-DDTHH:mm", "end": "YYYY-MM-DDTHH:mm", "location": "... (or null)"}]```. If there are no calendar events, output `[]`.'
			}
		];
		const response = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
			messages: prompt, response_format: CAL_JSON_SCHEMA
		}) as any;  // womp womp
		const events = response.response as CalEventType[];
		console.log('LLM Response:', JSON.stringify(response));

		// parse the events and create ICS files
		let eventDetails;
		const icsFiles: string[] = [];
		if (!events.length) {
			eventDetails = 'No calendar events were found in this email.';
		} else {
			const es = events.map(e => `<p>Title: ${e.title}<br>Start: ${e.start}<br>End: ${e.end}<br>Location: ${e.location}</p>`).join('\n');
			eventDetails = `<p>I found the following events in this email:</p>\n${es}`;

			for (const event of events) {
				const start = new Date(event.start);
				const end = new Date(event.end);
				const icsResult = createEvent({
					start: [start.getFullYear(), start.getMonth() + 1, start.getDate(), start.getHours(), start.getMinutes()],
					startOutputType: 'local',
					end: [end.getFullYear(), end.getMonth() + 1, end.getDate(), end.getHours(), end.getMinutes()],
					title: event.title,
					location: event.location ?? undefined,
					status: 'CONFIRMED',
					busyStatus: 'BUSY'
				});
				if (icsResult.error) {
					eventDetails += `\n<p>WARNING: Could not create calendar event file for an event: ${icsResult.error.toString()}</p>`;
				} else {
					icsFiles.push(icsResult.value!);
				}
			}
		}

		// set up the reply msg
		const msg = createMimeMessage();
		msg.setHeader('In-Reply-To', message.headers.get('Message-ID'));
		msg.setSender({ name: 'Calendar Bot', addr: message.to });
		msg.setRecipient(message.from);
		msg.setSubject(`Re: ${message.headers.get('Subject')}`);
		msg.addMessage({
			contentType: 'text/html',
			data: eventDetails
		});
		for (let icsIdx = 0; icsIdx < icsFiles.length; icsIdx++) {
			msg.addAttachment({
				filename: `event${icsIdx}.ics`,
				contentType: 'text/calendar',
				data: btoa(icsFiles[icsIdx])
			});
		}

		// send reply
		const replyMessage = new EmailMessage(
			message.to,
			message.from,
			msg.asRaw()
		);

		await message.reply(replyMessage);
	}
} satisfies ExportedHandler<Env>;
