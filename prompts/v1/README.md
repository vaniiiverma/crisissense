# Pipeline policies v1.0

| Role | Input | Output and decision rules |
| --- | --- | --- |
| Extractor | Ordered, masked citizen messages | The [Gemini system instruction](../../agents/extractor-v1.ts) asks for strict structured output, explicit nulls, and literal quotations. Suspected instruction-like reports skip the model and remain reviewable. |
| Prioritizer | Grounded hazard and injury fields | Entrapment or immediate danger is Critical. Injury or rising water is High. Supply or infrastructure issues are Medium. An explicit all-clear is Low. Unknown severity is Medium and needs review. If the rules engine finds immediate danger while the model returned a lower priority, the report stays Critical and is flagged for operator review. |
| Deduper | Accepted reports and received times | Merge only when all existing source reports support a match. Check location, incident type, the one-hour interval, and corroborating text or scene plus headcount. Retain conflicts and sources. |
| Planner | Incident severity, grounded condition, stated requests, and mock stock | Suggest teams and resources in priority order. Allocate a modeled unit to assess availability. Keep extracted requests separate from suggestions. |
| Auditor | Masked source text, structured extraction, and review actions | Validate quotation presence and field consistency. Withhold unsupported claims, require review for suspicious or provisional input, and accept location coordinates only via a catalog match confirmed by the operator. |

Deterministic stages use these policies directly in code. The model client retries temporary 503s and shares a 16-second deadline across the initial call, retries, and recovery. If a batch returns the wrong report count, the client discards that response and requests individual extractions. Reports that still lack a valid extraction use the provisional rules. The replay exercises that path with synthetic messages and an explicit outage control.
