export {
  norm,
  numbers,
  quoted,
  question,
  OutboundGate,
  checkSentence,
  outcome,
  VALID_STANCES,
  sanitiseNote,
  validateReply
} from "./core.js";

export { canonical, digest, recordDigest, slip, verifySlip, stale } from "./slip.js";
export { fetchCrossref, statusFromCrossref } from "./crossref.js";
