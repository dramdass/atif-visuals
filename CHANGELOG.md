# Changelog

## 0.1.7

- Reject single-snapshot k-anonymity residual differencing leaks on observable and unobservable pools in `validateFlow`.
- Align canonical JSON escaping with Python `ensure_ascii=True` on `U+007F`, fail closed on non-JSON values in `stableJSON` and errors in `verifyFlowDigest`, guard DOM bindings in `bind()` and `bindReplay()`, check `examples/demo.html` in CI, and pin CI to ATIF-evals v0.1.11.

## 0.1.6

- Enforce canonical SHA-256 digest validation on project companions (`verifyProjectDigest`) and reject malformed or prototype-polluting inputs.
- Bound topic map and strip input sizes, validate CSS class/ID prefixes strictly, and align CI with ATIF-evals v0.1.10.

## 0.1.5

- Reject synthetic replays that compare a full capture with a mismatched history projection. Ordered human text must agree; step IDs may be renumbered.

## 0.1.4

- Add dependency-free synthetic trajectory replay with full/history comparison and independent verifier reveal.
- Reproducible public ATIF normalization/window classification and deterministic candidate/check evidence.
- Validate manifest, escape text, and exercise keyboard navigation and responsive layout in real Chrome.

## 0.1.3

- Validate projects-v2 session-support markers and preserve legacy v1 digest validation.
- Export projectDetailsSupported for consumers to withhold nested legacy details.
- Test valid and malformed v2 markers and matching digests.
