# Changelog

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
