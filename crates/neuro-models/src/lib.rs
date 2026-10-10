pub mod entities;

pub use entities::*;

pub type DbPool = sqlx::PgPool;
