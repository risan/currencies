import { loadSources } from '../../lib/data.js';

export function GET() {
  return Response.json(loadSources());
}
