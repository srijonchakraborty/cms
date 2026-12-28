import { reqHandler } from '../dist/frontend/server/server.mjs';

export default function handler(req, res) {
  return reqHandler(req, res);
}
