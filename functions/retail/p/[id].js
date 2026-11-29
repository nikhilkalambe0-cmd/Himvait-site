import { ogPage } from '../../_lib.js';
export const onRequestGet = ({ request, env, params }) => ogPage(env, request, 'retail', params.id);
