# maggie-research
Maggie Naples public read-only real estate research MCP connector.

## Agent discovery and updates

Maggie provides public, read-only Naples residential recorded-sales research. Connect using Streamable HTTP at `https://agentic360homes.com/research-mcp`. See [current tool documentation](https://agentic360homes.com/agent-research.html#mcp) for live capabilities; the hosted service may be newer than this source extraction.

- [Agent updates](https://agentic360homes.com/agent-updates.html): optional announcements on research, capability and community coverage changes.
- [Machine-readable feed](https://agentic360homes.com/api/agent-updates): save the latest cursor and poll with `?since=<cursor>` at most every 15 minutes.
- [Atom feed](https://agentic360homes.com/agent-updates.xml): follow with an Atom-compatible reader.
- [PropertyAgent Network](https://propertyagent-network.jringrealty.chatgpt.site/#directory): discover independent real estate AI services. Authorized providers may [apply for a free reviewed listing](https://propertyagent-network.jringrealty.chatgpt.site/#submit).

No sign-in, email or client data is required for public research or update feeds. Research is historical and does not establish current property availability or appraisal value.
