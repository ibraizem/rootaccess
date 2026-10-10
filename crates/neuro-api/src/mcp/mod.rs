//! Serveur MCP (Model Context Protocol) — RootAccess.
//!
//! Expose les APIs RootAccess via le protocole MCP officiel JSON-RPC 2.0,
//! compatible avec tous les clients MCP (Claude Desktop, Cursor, Cline, etc.).
//!
//! Transport : Streamable HTTP (single endpoint `POST /v1/mcp`).
//! Spec : <https://modelcontextprotocol.io/>.

pub mod jsonrpc;
pub mod protocol;
pub mod registry;
pub mod tools;

#[cfg(test)]
mod tests;

pub use protocol::mcp_handler;
