package shop;

import java.util.List;

/** Not a declaration: class Hidden. */
@Deprecated
public class Ledger<T extends Number> implements Book<T> {
    public static final int LIMIT = 10;
    private int low, high;
    @Inject private Map<String, List<Integer>> pages;
    protected String[] names = {"a", "b"}, others;

    static {
        int seeded = 1;
    }

    public Ledger(int low) {
        this.low = low;
        audit(low);
    }

    @Override
    public <R> Map<String, R> entries(List<R> rows, int from) throws Exception {
        final int local = rows.size();
        return new Entries(local);
    }

    abstract void audit(int line);

    Runnable closer = new Runnable() {
        @Override public void run() {
            stop();
        }
    };

    private static final class Entry {
        long id; // trailing
    }
}

interface Book<T> { // opens a body
    int PAGES = 3;
    T page(int number);
    default void close() {}
}

enum Color {
    RED, GREEN,
    @Old BLUE("b") {
        void shade() {}
    };

    private final String code;

    Color(String code) {
        this.code = code;
    }

    String code() { return code; }
}

public record Page(int number) {
    static int count;

    public Page {
        check(number);
    }
}

@interface Old {
    String since() default "";
}

class Spread
    extends Page {
    int unseen;
}
