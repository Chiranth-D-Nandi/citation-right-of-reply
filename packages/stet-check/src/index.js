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
export { DOMAINS, keyDocument, resolveKeyJwk, signPayload, verifyReply, verifyChain } from "./attest.js";
export { readSigner, createKeyHandler, createSignHandler, createAckHandler } from "./sign-endpoint.js";
export { nearQuoteDrift, unitMismatch, negationFlip, causalLeap, certaintyShift, checkSentenceFull } from "./forensics.js";
export { leafHash, buildMerkleTree, inclusionProof, verifyInclusion } from "./log.js";
export { lookupDoiStatus } from "./retraction.js";
