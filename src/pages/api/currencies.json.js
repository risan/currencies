import { loadCurrencies } from '../../lib/data.js';

export function GET() {
  return Response.json(loadCurrencies());
}
