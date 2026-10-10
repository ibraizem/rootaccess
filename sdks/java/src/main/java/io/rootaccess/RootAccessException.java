package io.rootaccess;

public class RootAccessException extends RuntimeException {
    public final int status;
    public final String body;

    public RootAccessException(int status, String body) {
        super("RootAccess [" + status + "]: " + body);
        this.status = status;
        this.body = body;
    }
}
