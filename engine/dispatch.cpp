#include "dispatch.h"

// A bounded, allocation-free core shared by native C++ and WebAssembly.
// Invalid arguments are rejected before indexing. Arc and matrix bounds keep
// both the path arithmetic and the Hungarian potentials within signed int.
namespace {
constexpr int N = 128, E = 2048, INF = 1000000000;
struct Arc { int to, seconds, metres, id, next; };
Arc edges[E];
int head[N], vertices, count;
int duration[N], distance_m[N], parent[N], incoming[N];
bool ready;

bool valid(int v) { return v >= 0 && v < vertices; }
bool found(int v) { return ready && valid(v) && duration[v] < INF; }

struct Entry { int primary, secondary, v; };
bool before(Entry a, Entry b) {
    if (a.primary != b.primary) return a.primary < b.primary;
    if (a.secondary != b.secondary) return a.secondary < b.secondary;
    return a.v < b.v;
}

// There can be at most one successful relaxation per arc, plus the source.
struct MinHeap {
    Entry data[E + 2];
    int length;
    void push(Entry value) {
        int i = ++length;
        while (i > 1 && before(value, data[i / 2])) {
            data[i] = data[i / 2];
            i /= 2;
        }
        data[i] = value;
    }
    Entry pop() {
        Entry first = data[1], last = data[length--];
        int i = 1;
        while (2 * i <= length) {
            int child = 2 * i;
            if (child < length && before(data[child + 1], data[child])) ++child;
            if (!before(data[child], last)) break;
            data[i] = data[child];
            i = child;
        }
        data[i] = last;
        return first;
    }
} heap;

constexpr int R = 32, D = 64, MAX_PICKUP = 86400;
constexpr int UNMATCHED = R * MAX_PICKUP + 1;
int jobs, drivers, cost[R][D], assigned[R];
bool solved;

// Add one private-equivalent dummy column per job. Missing real edges cost
// more than any dummy. One extra dummy costs more than ALL pickup times
// combined, so the first objective is always maximum cardinality.
int weight(int i, int j) {
    if (j >= drivers) return UNMATCHED;
    return cost[i][j] < 0 ? 2 * UNMATCHED : cost[i][j];
}

void hungarian() {
    // One-based rows and columns. Column 0 roots an augmenting path.
    int u[R + 1], v[D + R + 1], match[D + R + 1], prev[D + R + 1];
    const int cols = drivers + jobs;
    for (int i = 0; i <= jobs; ++i) u[i] = 0;
    for (int j = 0; j <= cols; ++j) v[j] = match[j] = 0;
    for (int i = 1; i <= jobs; ++i) {
        match[0] = i;
        int j0 = 0, slack[D + R + 1];
        bool used[D + R + 1];
        for (int j = 0; j <= cols; ++j) {
            slack[j] = INF;
            used[j] = false;
        }
        do {
            used[j0] = true;
            int row = match[j0], delta = INF, next = 0;
            for (int j = 1; j <= cols; ++j) {
                if (used[j]) continue;
                int reduced = weight(row - 1, j - 1) - u[row] - v[j];
                if (reduced < slack[j]) {
                    slack[j] = reduced;
                    prev[j] = j0;
                }
                if (slack[j] < delta) {
                    delta = slack[j];
                    next = j;
                }
            }
            for (int j = 0; j <= cols; ++j) {
                if (used[j]) {
                    u[match[j]] += delta;
                    v[j] -= delta;
                } else slack[j] -= delta;
            }
            j0 = next;
        } while (match[j0]);
        do {
            int other = prev[j0];
            match[j0] = match[other];
            j0 = other;
        } while (j0);
    }
    for (int j = 1; j <= drivers; ++j)
        if (match[j] != 0) assigned[match[j] - 1] = j - 1;
}

void greedy() {
    bool taken[D];
    for (int j = 0; j < drivers; ++j) taken[j] = false;
    for (int i = 0; i < jobs; ++i) {
        int best = INF;
        for (int j = 0; j < drivers; ++j) {
            if (!taken[j] && cost[i][j] >= 0 && cost[i][j] < best) {
                best = cost[i][j];
                assigned[i] = j;
            }
        }
        if (assigned[i] >= 0) taken[assigned[i]] = true;
    }
}
} // namespace

int reset_graph(int n) {
    ready = false;
    vertices = count = 0;
    if (n < 1 || n > N) return 0;
    vertices = n;
    for (int i = 0; i < n; ++i) head[i] = -1;
    return 1;
}
int add_arc(int a, int b, int secs, int metres, int id) {
    if (!valid(a) || !valid(b) || a == b || secs <= 0 || metres <= 0 ||
        secs > 1000000 || metres > 1000000 || id < 0 || count >= E) return 0;
    ready = false;
    edges[count] = {b, secs, metres, id, head[a]};
    head[a] = count++;
    return 1;
}
int route_from(int source, int by_distance) {
    ready = false;
    if (!valid(source) || (by_distance != 0 && by_distance != 1)) return 0;
    auto key = [by_distance](int t, int d, int v) {
        return by_distance ? Entry{d, t, v} : Entry{t, d, v};
    };
    heap.length = 0;
    for (int v = 0; v < vertices; ++v) {
        duration[v] = distance_m[v] = INF;
        parent[v] = incoming[v] = -1;
    }
    duration[source] = distance_m[source] = 0;
    heap.push({0, 0, source});
    while (heap.length) {
        Entry cur = heap.pop();
        int a = cur.v;
        if (before(key(duration[a], distance_m[a], a), cur)) continue;
        for (int p = head[a]; p != -1; p = edges[p].next) {
            const Arc& e = edges[p];
            int b = e.to, t = duration[a] + e.seconds, d = distance_m[a] + e.metres;
            Entry candidate = key(t, d, b);
            if (!before(candidate, key(duration[b], distance_m[b], b))) continue;
            duration[b] = t;
            distance_m[b] = d;
            parent[b] = a;
            incoming[b] = e.id;
            heap.push(candidate);
        }
    }
    ready = true;
    return 1;
}
int seconds_to(int v) { return found(v) ? duration[v] : -1; }
int metres_to(int v) { return found(v) ? distance_m[v] : -1; }
int previous(int v) { return found(v) ? parent[v] : -1; }
int via_road(int v) { return found(v) ? incoming[v] : -1; }

int reset_jobs(int rows, int cols) {
    solved = false;
    jobs = drivers = 0;
    if (rows < 1 || rows > R || cols < 0 || cols > D) return 0;
    jobs = rows;
    drivers = cols;
    for (int i = 0; i < jobs; ++i)
        for (int j = 0; j < drivers; ++j) cost[i][j] = -1;
    return 1;
}
int set_cost(int row, int col, int secs) {
    if (row < 0 || col < 0 || row >= jobs || col >= drivers ||
        secs < -1 || secs > MAX_PICKUP) return 0;
    cost[row][col] = secs;
    solved = false;
    return 1;
}
int assign_jobs(int optimal) {
    if (!jobs || (optimal != 0 && optimal != 1)) return -1;
    for (int i = 0; i < jobs; ++i) assigned[i] = -1;
    if (optimal) hungarian();
    else greedy();
    solved = true;
    int served = 0;
    for (int i = 0; i < jobs; ++i) served += (assigned[i] >= 0);
    return served;
}
int driver_for(int i) { return solved && i >= 0 && i < jobs ? assigned[i] : -1; }
