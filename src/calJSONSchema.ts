export const CAL_JSON_SCHEMA = {
	'type': 'json_schema',
	'json_schema': {
		'type': 'array',
		'items': {
			'type': 'object',
			'properties': {
				'title': {
					'type': 'string'
				},
				'start': {
					'type': 'string'
				},
				'end': {
					'type': 'string'
				},
				'location': {
					'type': 'string'
				}
			},
			'required': [
				'title', 'start', 'end'
			]
		}
	}
};

export interface CalEventType {
	title: string;
	start: string;
	end: string;
	location: string | null;
}
