# Maggie public research connector

Live endpoint: https://agentic360homes.com/research-mcp (streamable HTTP).

This repository contains the public research handler and its market/amenity helpers extracted from the Maggie service. The host supplies a map of base64-encoded published research assets to `handleResearchMcp(request, assets)`. Internal traffic logging is omitted. The live endpoint provides two read-only tools: `get_real_estate_intelligence` and `get_research_catalog`.

Private inquiry tools, accounts, authentication, analytics, customer records, production credentials, and private business systems are not included. Reports contain historical recorded sales, not live MLS data or appraisals.

`server.json` is the proposed registry manifest for 1.0.2; publication to the official registry is separate.
