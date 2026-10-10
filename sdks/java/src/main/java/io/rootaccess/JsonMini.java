package io.rootaccess;

import java.util.Map;
import java.util.List;

/**
 * Mini JSON encoder/decoder pour éviter une dep externe (Jackson/Gson).
 * Couvre les besoins minimaux du SDK : encode Map<String,Object> en JSON.
 * Pour un vrai usage utiliser Jackson — c'est un v0.1 placeholder.
 */
final class JsonMini {
    private JsonMini() {}

    static String encode(Object value) {
        if (value == null) return "null";
        if (value instanceof Boolean || value instanceof Number) return value.toString();
        if (value instanceof String s) return quote(s);
        if (value instanceof Map<?, ?> m) {
            var sb = new StringBuilder("{");
            boolean first = true;
            for (var e : m.entrySet()) {
                if (!first) sb.append(",");
                sb.append(quote(e.getKey().toString())).append(":").append(encode(e.getValue()));
                first = false;
            }
            return sb.append("}").toString();
        }
        if (value instanceof List<?> l) {
            var sb = new StringBuilder("[");
            for (int i = 0; i < l.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(encode(l.get(i)));
            }
            return sb.append("]").toString();
        }
        return quote(value.toString());
    }

    private static String quote(String s) {
        var sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.append("\"").toString();
    }
}
