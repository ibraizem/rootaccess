use axum::{
    middleware::Next,
    response::IntoResponse,
    response::Response,
    extract::Request,
};

use crate::error::ApiError;
use crate::middleware::auth::Claims;

pub async fn require_admin(req: Request, next: Next) -> Response {
    let claims = match req.extensions().get::<Claims>() {
        Some(c) => c,
        None => return ApiError::Unauthorized.into_response(),
    };

    if claims.role != "admin" && claims.role != "super_admin" {
        return ApiError::Forbidden.into_response();
    }

    next.run(req).await
}
