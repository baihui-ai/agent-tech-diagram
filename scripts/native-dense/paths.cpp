#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <map>
#include <queue>
#include <random>

#include <vector>
using namespace std;
// All coordinates are diagram pixels. The two routing resolutions use the same
// port and label semantics.
struct Port {
  int v, d;
};
struct Cut {
  double w, h;
};
struct Rect {
  double x, y, w, h;
};
struct Node {
  int next[4];
  bool permitsBridge;
};
struct Edge {
  vector<Port> p[2];
  vector<Cut> cuts;
};
struct Used {
  int arms = 0, straight = -1;
};
struct Route {
  int sourcePort = -1, targetPort = -1, profile = -1, center = -1;
  vector<int> cells;
  double labelX = 0, labelY = 0;
};
struct Dock {
  int profile, center, axis, a, b;
  Rect box;
};
struct Tree {
  vector<double> dist;
  vector<int> prev, start;
};
int gridWidth, gridHeight, edgeCount, cellCount, step[4], padding = 6;
double pitch, ox, oy;
vector<Node> board;
vector<Used> used;
vector<char> bridgeAllowed;
vector<Edge> edges;
vector<Rect> fixedRects;
struct DockRef {
  int slot, profile;
};
// A label footprint is shared across edges. Only cell, orientation and label
// offset identify a dock within that footprint. The smaller per-edge view is
// built on demand.
using DockOrder = pair<uint32_t, uint32_t>;
vector<vector<DockOrder>> spatial;
vector<vector<int>> shapes;
vector<Dock> pool;
map<pair<double, double>, int> footprints;
constexpr size_t MaxDockIndexBytes = 64 * 1024 * 1024;
constexpr size_t MaxDockReferenceBytes = 16 * 1024 * 1024;
// Flat open addressing gives a hard, allocator-independent bound on the shared
// lookup. An empty slot is zero. The value is a shared dock id plus one.
struct KeySlot {
  uint64_t key;
  uint32_t value;
};
vector<KeySlot> lookup;
#ifdef LILY_ER_PORTS
static size_t erDockBytes = 0;
#endif
size_t orderCapacityBytes = 0;
size_t maxReferences = 0;
int lookupEntry(uint64_t key) {
  if (lookup.empty())
    lookup.resize(1u << 21);
  size_t slot = (key * 11400714819323198485ull) >> (64 - 21);
  while (lookup[slot].value && lookup[slot].key != key)
    slot = (slot + 1) & (lookup.size() - 1);
  return int(slot);
}
void storeDock(int edge, int profile, int v, int axis, int side, int offset,
               int a, int b, Rect box) {
  auto shape = footprints.emplace(make_pair(box.w, box.h), footprints.size())
                   .first->second;
  if (profile >= shapes[edge].size())
    shapes[edge].resize(profile + 1, -1);
  shapes[edge][profile] = shape;
  if (shape >= spatial.size())
    spatial.resize(shape + 1);
  const uint32_t order = ((v * 2 + axis) * 3 + (offset + 1)) * 3 + side + 1;
  const uint64_t key = uint64_t(shape) * cellCount * 18 + order;
  const int entry = lookupEntry(key);
  if (lookup[entry].value)
    return;
  if (pool.size() >= 2000000)
    exit(3);
  auto &index = spatial[shape];
  if (index.size() == index.capacity()) {
    const size_t next = max(size_t(256), index.capacity() * 2);
    const size_t bytes = (next - index.capacity()) * sizeof(DockOrder);
#ifdef LILY_ER_PORTS
    if (lookup.capacity() * sizeof(KeySlot) + erDockBytes + orderCapacityBytes + bytes >
#else
    if (lookup.capacity() * sizeof(KeySlot) + orderCapacityBytes + bytes >
#endif
        MaxDockIndexBytes)
      exit(3);
    index.reserve(next);
    orderCapacityBytes += bytes;
  }
  const uint32_t id = pool.size();
  lookup[entry] = {key, id + 1};
  index.push_back({order, id});
  pool.push_back({0, v, axis, a, b, box});
}
long long expanded = 0, remaining = 5000000;
#ifdef LILY_ER_PORTS
#include "../native-er/budget.hpp"
#endif
#ifdef LILY_FLOW_PORTS
#include "../native-flow/budget.hpp"
#define erPrep(n) flowPrepare(n)
#define erCall() flowCall()
#endif

vector<double> demand, pressure;
bool overlaps(Rect a, Rect b, double pad) {
  return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad &&
         a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
}
double X(int v) { return ox + (v % gridWidth) * pitch; }
double Y(int v) { return oy + (v / gridWidth) * pitch; }
Rect segmentBounds(int v, int n) {
  return {min(X(v), X(n)), min(Y(v), Y(n)), abs(X(v) - X(n)), abs(Y(v) - Y(n))};
}
bool canPass(int v, int in, int d) {
  if ((in + 2) % 4 == d)
    return false;
  auto u = used[v];
  int mask = (1 << ((in + 2) % 4)) | (1 << d);
  if (u.arms & mask)
    return false;
  return !u.arms || (board[v].permitsBridge && bridgeAllowed[v] &&
                     u.straight >= 0 && u.straight != in % 2 && in == d);
}
struct Mark {
  vector<char> node;
  vector<unsigned> arm;
  vector<Rect> boxes;
};
struct Window {
  int left, top, right, bottom;
  bool contains(int v) {
    int x = v % gridWidth, y = v / gridWidth;
    return x >= left && x <= right && y >= top && y <= bottom;
  }
};
// Distances include incoming orientation, so a route cannot turn at a bridge.
Tree shortestPaths(const vector<Port> &ports, const Mark &blocked,
                   Window bounds) {

#ifdef LILY_ER_PORTS
  erCall();
  erPrep(cellCount);
#endif
  int n = cellCount * 4;
  Tree t{vector<double>(n, 1e9), vector<int>(n, -3), vector<int>(n, -1)};
  using Q = pair<double, int>;
  priority_queue<Q, vector<Q>, greater<Q>> pq;
  for (int i = 0; i < (int)ports.size(); ++i) {
    auto p = ports[i];
    auto id = 4 * p.v + p.d;
    if (used[p.v].arms || blocked.node[p.v])
      continue;
    t.dist[id] = 0;
    t.prev[id] = -1;
    t.start[id] = i;
    pq.push({0, id});
  }
  int thisSearch = 0;
  while (!pq.empty()) {
#ifdef LILY_ER_PORTS
    if (thisSearch >= 64000) return t;
#endif
    if (expanded >= remaining || thisSearch >= 300000)
      return t;
    auto [cost, s] = pq.top();
    pq.pop();
    if (cost != t.dist[s])
      continue;
    int v = s / 4, in = s % 4;
#ifdef LILY_FLOW_PORTS
    if (!flowExpand()) return t;
#endif
    ++expanded;
    ++thisSearch;
    for (int d = 0; d < 4; ++d) {
      if (!canPass(v, in, d) || (blocked.arm[v] & (1 << d)))
        continue;
      int nv = board[v].next[d];
      if (nv < 0 || !bounds.contains(nv) ||
          (pitch < 20 && used[v].arms && used[nv].arms) || blocked.node[nv] ||
          (used[nv].arms & (1 << ((d + 2) % 4))))
        continue;
      double nc =
          fma(pressure[nv], .23,
              cost + 1 + (in == d ? 0 : 2.4) + (used[v].arms ? 7. : 0.));
      int ns = 4 * nv + d;
      if (nc < t.dist[ns]) {
        t.dist[ns] = nc;
        t.prev[ns] = s;
        t.start[ns] = t.start[s];
        pq.push({nc, ns});
      }
    }
  }
  return t;
}
void addBlocks(const Rect &box, Mark &blocked) {
  blocked.boxes.push_back(box);
  int x0 = max(0, int(floor((box.x - ox - padding) / pitch)) - 1),
      x1 = min(gridWidth - 1,
               int(ceil((box.x + box.w - ox + padding) / pitch)) + 1),
      y0 = max(0, int(floor((box.y - oy - padding) / pitch)) - 1),
      y1 = min(gridHeight - 1,
               int(ceil((box.y + box.h - oy + padding) / pitch)) + 1);
  for (int i = x0; i <= x1; ++i)
    for (int j = y0; j <= y1; ++j) {
      int v = j * gridWidth + i;
      if (overlaps({X(v) - 10, Y(v) - 12, 20, 15}, box, 2))
        bridgeAllowed[v] = 0;
      if (overlaps({X(v), Y(v), 0, 0}, box, padding))
        blocked.node[v] = 1;
      for (int d = 0; d < 4; ++d) {
        int n = board[v].next[d];
        if (n >= 0 && overlaps(segmentBounds(v, n), box, padding))
          blocked.arm[v] |= 1 << d;
      }
    }
}
bool containsPrior(const Rect &box) {
  int x0 = max(0, int(floor((box.x - ox - padding) / pitch)) - 1),
      x1 = min(gridWidth - 1,
               int(ceil((box.x + box.w - ox + padding) / pitch)) + 1),
      y0 = max(0, int(floor((box.y - oy - padding) / pitch)) - 1),
      y1 = min(gridHeight - 1,
               int(ceil((box.y + box.h - oy + padding) / pitch)) + 1);
  for (int j = y0; j <= y1; ++j)
    for (int i = x0; i <= x1; ++i) {
      int v = j * gridWidth + i, m = used[v].arms;
      if (!m)
        continue;
      if (m == 15 && overlaps({X(v) - 10, Y(v) - 12, 20, 15}, box, 2))
        return true;
      if (overlaps({X(v), Y(v), 0, 0}, box, padding))
        return true;
      for (int d = 0; d < 4; ++d)
        if (m & (1 << d)) {
          int nv = v + step[d];
          if (nv >= 0 && nv < cellCount &&
              abs((v % gridWidth) - (nv % gridWidth)) <= 1 &&
              overlaps(segmentBounds(v, nv), box, padding))
            return true;
        }
    }
  return false;
}
Route findRoute(int ix, const Mark &blocked, mt19937 &rng) {
#ifdef LILY_FLOW_PORTS
  flowOwner=ix;
#endif
  auto &e = edges[ix];

#ifdef LILY_ER_PORTS
  erPrep(cellCount);
#endif
  pressure = demand;
  for (auto &ps : e.p)
    for (auto &p : ps)
      for (int dy = -2; dy <= 2; dy++)
        for (int dx = -2; dx <= 2; dx++) {
          int x = p.v % gridWidth + dx, y = p.v / gridWidth + dy;
          if (x >= 0 && x < gridWidth && y >= 0 && y < gridHeight)
            pressure[y * gridWidth + x] = 0;
        }
  int l = gridWidth, r = 0, t = gridHeight, b = 0;
  for (const auto &ps : e.p)
    for (const Port &p : ps) {
      int col = p.v % gridWidth, row = p.v / gridWidth;
      l = min(col, l);
      r = max(col, r);
      t = min(t, row);
      b = max(b, row);
    }
  int pad = max(8, int(ceil(162 / pitch)));
  Window box{l - pad, t - pad, r + pad, b + pad};
  vector<DockRef> local;
  for (int prof = 0; prof < shapes[ix].size(); ++prof) {
    int shape = shapes[ix][prof];
    if (shape < 0)
      continue;
    for (const auto &entry : spatial[shape]) {
      const int idx = entry.second;
      if (box.contains(pool[idx].center)) {
        if (local.size() >= MaxDockReferenceBytes / sizeof(DockRef))
          exit(3);
        local.push_back({idx, prof});
        maxReferences = max(maxReferences, local.size());
      }
    }
  }
  auto S = shortestPaths(e.p[0], blocked, box),
       T = shortestPaths(e.p[1], blocked, box);
  struct Choice {
    double cost;
    int i, ss, st, dir;
  };
  vector<Choice> options;
  for (int i = 0; i < (int)local.size(); ++i) {
    const auto &k = pool[local[i].slot];
    if (!box.contains(k.center) || blocked.node[k.a] || blocked.node[k.b] ||
        blocked.node[k.center] || used[k.a].arms || used[k.b].arms)
      continue;
    bool occupied = false;
    for (auto &r : blocked.boxes)
      if (overlaps(k.box, r, 8)) {
        occupied = true;
        break;
      }
    if (occupied || containsPrior(k.box))
      continue;
    bool lineSafe = true;
    for (int v = k.a; v != k.b; v += step[k.axis]) {
      if (blocked.node[v] || blocked.arm[v] & (1 << k.axis) || used[v].arms ||
          used[v + step[k.axis]].arms) {
        lineSafe = false;
        break;
      }
    }
    if (!lineSafe)
      continue;
    for (int sign = 0; sign < 2; ++sign) {
      int d = k.axis + 2 * sign, a = sign ? k.b : k.a, b = sign ? k.a : k.b;
      int xs = -1, xt = -1;
      double ds = 1e9, dt = 1e9;
      for (int dir = 0; dir < 4; ++dir) {
        int s = 4 * a + dir, t = 4 * b + dir;
        double as = S.dist[s] + (dir != d ? 2.4 : 0),
               at = T.dist[t] + (dir != (d + 2) % 4 ? 2.4 : 0);
        if (canPass(a, dir, d) && as < ds) {
          xs = s;
          ds = as;
        }
        if (canPass(b, dir, (d + 2) % 4) && at < dt) {
          xt = t;
          dt = at;
        }
      }
      if (xs >= 0 && xt >= 0) {
        double jitter = (rng() % 100) * .0005;
        options.push_back({ds + dt + abs((b - a) / step[d]) +
                               k.box.w * k.box.h * .00011 + jitter,
                           i, xs, xt, d});
      }
    }
  }
  stable_sort(options.begin(), options.end(),
              [](auto &a, auto &b) { return a.cost < b.cost; });
  for (int i = 0; i < (int)options.size() && i < 200; ++i) {
    auto z = options[i];
    const auto &k = pool[local[z.i].slot];
    int a = z.ss / 4, b = z.st / 4, d = z.dir;
    vector<int> cells;
    for (int s = z.ss; s != -1; s = S.prev[s])
      cells.push_back(s / 4);
    reverse(cells.begin(), cells.end());
    bool valid = true;
    for (int j = 1; j < (int)cells.size(); ++j)
      if (overlaps(segmentBounds(cells[j - 1], cells[j]), k.box, 4)) {
        valid = false;
        break;
      }
    if (!valid)
      continue;
    for (int v = a; v != b;) {
      v += step[d];
      cells.push_back(v);
    }
    for (int s = z.st; T.prev[s] != -1;) {
      int old = s;
      s = T.prev[s];
      if (overlaps(segmentBounds(old / 4, s / 4), k.box, 4)) {
        valid = false;
        break;
      }
      cells.push_back(s / 4);
    }
    if (!valid)
      continue;
    vector<char> seen(cellCount);
    for (int v : cells)
      if (seen[v]++) {
        valid = false;
        break;
      }
    vector<int> crossed;
    for (int v : cells)
      if (used[v].arms) {
        for (int u : crossed) {
          if (hypot(X(v) - X(u), Y(v) - Y(u)) < 20 ||
              (abs(X(v) - X(u)) < 20 && abs(Y(v) - Y(u)) < 16))
            valid = false;
        }
        if (overlaps({X(v) - 10, Y(v) - 12, 20, 15}, k.box, 2))
          valid = false;
        crossed.push_back(v);
      }
    if (valid)
      return {S.start[z.ss], T.start[z.st], local[z.i].profile, k.center, cells,
              k.box.x,       k.box.y};
  }
  return {};
}
int direction(int a, int b) {
  for (int d = 0; d < 4; ++d)
    if (b - a == step[d])
      return d;
  abort();
}
// Compatibility is evaluated against both the entire route and its own label.
struct ChoiceRoute {
  Route r;
  int e;
  vector<int> cells, arms, straight;
  Rect box;
};
vector<ChoiceRoute> routeBank;
vector<vector<int>> options;
vector<vector<unsigned char>> badPair;
ChoiceRoute makeChoice(int i, Route r) {
  ChoiceRoute c;
  c.r = r;
  c.e = i;
  auto z = edges[i].cuts[r.profile];
  c.box = {r.labelX, r.labelY, z.w, z.h};
  vector<array<int, 3>> tmp;
  for (int j = 0; j < (int)r.cells.size(); j++) {
    int v = r.cells[j],
        enter =
            j ? direction(r.cells[j - 1], v) : edges[i].p[0][r.sourcePort].d,
        leave = j + 1 < (int)r.cells.size()
                    ? direction(v, r.cells[j + 1])
                    : (edges[i].p[1][r.targetPort].d + 2) % 4;
    tmp.push_back(
        {v, (1 << ((enter + 2) % 4)) | (1 << leave),
         j && j + 1 < (int)r.cells.size() && enter == leave ? enter % 2 : -1});
  }
  sort(tmp.begin(), tmp.end());
  for (auto t : tmp) {
    c.cells.push_back(t[0]);
    c.arms.push_back(t[1]);
    c.straight.push_back(t[2]);
  }
  return c;
}
bool intersectsLabel(const ChoiceRoute &c, Rect b) {
  for (int i = 0; i < c.cells.size(); i++) {
    int v = c.cells[i];
    if (overlaps(segmentBounds(v, v), b, 6))
      return true;
    for (int d = 0; d < 4; d++)
      if (c.arms[i] & (1 << d)) {
        int n = v + step[d];
        if (n >= 0 && n < cellCount &&
            abs(v % gridWidth - n % gridWidth) <= 1 &&
            overlaps(segmentBounds(v, n), b, 6))
          return true;
      }
  }
  return false;
}
bool incompatible(const ChoiceRoute &a, const ChoiceRoute &b) {
  if (a.e == b.e || overlaps(a.box, b.box, 8) || intersectsLabel(a, b.box) ||
      intersectsLabel(b, a.box))
    return true;
  int i = 0, j = 0;
  vector<int> cr;
  while (i < a.cells.size() && j < b.cells.size()) {
    int u = a.cells[i], v = b.cells[j];
    if (u < v) {
      i++;
      continue;
    }
    if (u > v) {
      j++;
      continue;
    }
    if ((a.arms[i] & b.arms[j]) || a.straight[i] < 0 || b.straight[j] < 0 ||
        a.straight[i] == b.straight[j] || !board[v].permitsBridge)
      return true;
    Rect mask{X(v) - 10, Y(v) - 12, 20, 15};
    if (overlaps(mask, a.box, 2) || overlaps(mask, b.box, 2))
      return true;
    for (auto p : cr)
      if (hypot(X(p) - X(v), Y(p) - Y(v)) < 20 ||
          (abs(X(p) - X(v)) < 20 && abs(Y(p) - Y(v)) < 16))
        return true;
    cr.push_back(v);
    i++;
    j++;
  }
  return false;
}
int addChoice(int e, const Route &r) {
  if (r.sourcePort < 0)
    return -1;
  for (int j : options[e]) {
    auto &a = routeBank[j].r;
    if (a.profile == r.profile && a.labelX == r.labelX &&
        a.labelY == r.labelY && a.cells == r.cells)
      return j;
  }
  if (options[e].size() >= 36)
    return -1;
  auto c = makeChoice(e, r);
  int n = routeBank.size();
  vector<unsigned char> rel(n + 1, 1);
  for (int j = 0; j < n; j++)
    rel[j] = incompatible(c, routeBank[j]);
  routeBank.push_back(std::move(c));
  badPair.push_back(std::move(rel));
  options[e].push_back(n);
  return n;
}
bool choicesConflict(int a, int b) {
  return a >= 0 && b >= 0 && badPair[max(a, b)][min(a, b)];
}
vector<Route> combineRoutes(const vector<Route> &normal, mt19937 &rng,
                            int &solved) {
  vector<int> a(edgeCount, -1), winner, blocked;
  int best = -1;
  for (int i = 0; i < edgeCount; i++)
    if (normal[i].sourcePort >= 0)
      a[i] = addChoice(i, normal[i]);
  for (int it = 0; it < 11000; it++) {
    blocked.clear();
    int done = 0;
    for (int i = 0; i < edgeCount; i++) {
      if (a[i] < 0)
        blocked.push_back(i);
      else
        done++;
    }
    if (done > best) {
      best = done;
      winner = a;
    }
    if (!blocked.size())
      break;
    if ((it % 197) == 196)
      a = winner;
    int e = blocked[rng() % blocked.size()];
    if (a[e] >= 0 || options[e].empty())
      continue;
    int low = 999, sel = -1, ties = 0;
    for (int k : options[e]) {
      int nc = 0;
      for (int j : a)
        nc += choicesConflict(k, j);
      if (nc < low) {
        low = nc;
        sel = k;
        ties = 1;
      } else if (nc == low && rng() % ++ties == 0)
        sel = k;
    }
    if (low > 2 && it % 39)
      continue;
    for (int &i : a)
      if (choicesConflict(sel, i))
        i = -1;
    a[e] = sel;
  }
  vector<Route> result(edgeCount);
  for (int i = 0; i < edgeCount; i++)
    if (winner[i] >= 0)
      result[i] = routeBank[winner[i]].r;
  solved = best;
  return result;
}
int main(int argc, char **argv) {
  cin >> gridWidth >> gridHeight >> edgeCount;
  if (gridWidth <= 0 || gridHeight <= 0 || gridWidth > 600 ||
      gridHeight > 320 || edgeCount < 1 || edgeCount > 100)
    return 2;
  remaining = argc > 3 ? clamp(atoll(argv[3]), 0LL, 5000000LL) : 5000000;

#ifdef LILY_ER_PORTS
#ifdef LILY_FLOW_PORTS
  if (argc != 8 || !flowInit(argv[7],edgeCount)) return 2;
#else
  if (argc != 7) return 2;
#endif
  erRounds=clamp(atoi(argv[4]),1,600);
  erCallLimit=clamp(atoll(argv[5]),0LL,4000LL);
  erPrepLimit=clamp(atoll(argv[6]),0LL,240000000LL);
  std::atexit(erReport);
  erPrep(1LL*gridWidth*gridHeight);
#endif
  cellCount = gridWidth * gridHeight;
  step[0] = 1;
  step[1] = gridWidth;
  step[2] = -1;
  step[3] = -gridWidth;
  board.resize(cellCount);
  edges.resize(edgeCount);

  shapes.resize(edgeCount);
  for (int v = 0; v < cellCount; ++v) {
    for (int j = 0; j < 4; ++j) {
      int a;
      cin >> a;
      board[v].next[j] = a ? v + step[j] : -1;
    }
    cin >> board[v].permitsBridge;
  }
  for (auto &e : edges)
    for (int s = 0; s < 2; ++s) {
      int k;
      cin >> k;
      while (k--) {
        int v, d;
        cin >> v >> d;
        e.p[s].push_back({v, d});
      }
    }
  demand.assign(cellCount, 0);
  for (const auto &e : edges)
    for (const auto &ps : e.p) {
#ifdef LILY_FLOW_PORTS
      flowOwner=&e - edges.data();
#endif

#ifdef LILY_ER_PORTS
      erPrep(cellCount);
#endif
      vector<double> tmp(cellCount);
      for (const auto &p : ps)
        for (int dy = -3; dy <= 3; dy++)
          for (int dx = -3; dx <= 3; dx++) {

#ifdef LILY_ER_PORTS
            erPrep(1);
#endif
            int x = p.v % gridWidth + dx, y = p.v / gridWidth + dy;
            if (x < 0 || x >= gridWidth || y < 0 || y >= gridHeight)
              continue;
            int v = y * gridWidth + x;
            tmp[v] = max(tmp[v], 1. / (1 + .5 * (abs(dx) + abs(dy))));
          }
      for (int v = 0; v < cellCount; v++)
        demand[v] += tmp[v];
    }
  int obstacleCount;
  cin >> pitch >> ox >> oy >> obstacleCount;
  while (obstacleCount--) {
    Rect r;
    cin >> r.x >> r.y >> r.w >> r.h;
    fixedRects.push_back(r);
  }
  for (int ix = 0; ix < edgeCount; ++ix) {
#ifdef LILY_FLOW_PORTS
    flowOwner=ix;
#endif
    int k;
    cin >> k;
    auto &e = edges[ix];
    while (k--) {
      Cut p;
      cin >> p.w >> p.h;
      e.cuts.push_back(p);
    }
    int xmin = gridWidth, ymin = gridHeight, xmax = 0, ymax = 0;
    for (auto &ps : e.p)
      for (auto &p : ps) {
        xmin = min(xmin, p.v % gridWidth);
        xmax = max(xmax, p.v % gridWidth);
        ymin = min(ymin, p.v / gridWidth);
        ymax = max(ymax, p.v / gridWidth);
      }
    int band = max(8, int(ceil(162 / pitch)));
    for (int c = 0; c < (int)e.cuts.size(); ++c) {
      auto p = e.cuts[c];
#ifdef LILY_ER_PORTS
      // Equal label footprints share the same valid placements on this board.
      // Record failed cells too, so overlap among endpoint windows is cheap.
      auto &visited = erDockCells[make_pair(p.w, p.h)];
      if (visited.empty()) {
        const size_t reservedLookup = (1u << 21) * sizeof(KeySlot);
        if (reservedLookup + orderCapacityBytes + erDockBytes + cellCount > MaxDockIndexBytes) exit(3);
        erPrep(cellCount);
        visited.resize(cellCount);
        erDockBytes += visited.capacity();
      }
#endif

#ifdef LILY_ER_PORTS
      erPrep(cellCount);
#endif
      for (int v = 0; v < cellCount; ++v) {
        if (v % gridWidth < xmin - band || v % gridWidth > xmax + band ||
            v / gridWidth < ymin - band || v / gridWidth > ymax + band)
          continue;
#ifdef LILY_ER_PORTS
        if (visited[v]) {
          if (visited[v] == 2) {
            if (shapes[ix].size() <= c) shapes[ix].resize(c + 1, -1);
            shapes[ix][c] = footprints.at(make_pair(p.w, p.h));
          }
          continue;
        }
        visited[v] = 1;
#endif
        for (int axis = 0; axis < 2; ++axis)
          for (int offset = -1; offset <= 1; ++offset)
            for (int side = -1; side <= 1; ++side) {

#ifdef LILY_ER_PORTS
              erPrep(1);
#endif
              if (!side && offset)
                continue;
              auto box = Rect{X(v) - p.w / 2, Y(v) - p.h / 2, p.w, p.h};
              if (side) {
                if (axis == 0)
                  box.y = Y(v) + (side == 1 ? 5 : -5 - p.h);
                else
                  box.x = X(v) + (side == 1 ? 5 : -5 - p.w);
              }
              if (side && offset) {
                if (axis == 0)
                  box.x += offset * max(0., p.w / 2 - 8);
                else
                  box.y += offset * max(0., p.h / 2 - 8);
              }
              if (box.x < 6 || box.y < 6 || box.x + box.w > X(gridWidth - 1) ||
                  box.y + box.h > Y(cellCount - 1))
                continue;
              bool ok = true;
              for (auto &r : fixedRects)
                if (overlaps(box, r, 7)) {
                  ok = false;
                  break;
                }
              if (!ok)
                continue;
              int steps = side ? 1 : ceil(((axis ? p.h : p.w) / 2 + 6) / pitch);
              int a = v, b = v;
              for (int i = 0; i < steps && a >= 0 && b >= 0; ++i) {
                a = board[a].next[axis + 2];
                b = board[b].next[axis];
              }
              if (a >= 0 && b >= 0) {
#ifdef LILY_ER_PORTS
                visited[v] = 2;
#endif
                storeDock(ix, c, v, axis, side, offset, a, b, box);
              }
            }
      }
    }
  }

#ifdef LILY_FLOW_PORTS
  flowOwner=-1;
#endif
  for (auto &index : spatial)
    sort(index.begin(), index.end());
  vector<KeySlot>().swap(lookup);
  // The fine pass treats every prior route, bridge and label as occupied
  // geometry.
  if (edgeCount == 1) {
    struct Seg {
      double x, y, X, Y;
      int edge;
    };
    vector<Seg> segments;
    int count;
    cin >> count;

#ifdef LILY_ER_PORTS
    erPrep(cellCount * 3LL);
#endif
    vector<pair<int, int>> incident(cellCount, {-1, 0});
    for (int k = 0; k < count; k++) {
      int edge;
      double ax, ay, bx, by;
      cin >> edge >> ax >> ay >> bx >> by;
      segments.push_back({ax, ay, bx, by, edge});
    }
    used = vector<Used>(cellCount);
    bridgeAllowed.assign(cellCount, 1);
    Mark blocked{vector<char>(cellCount), vector<unsigned>(cellCount), {}};
    auto touch = [&](Rect a, Rect b) {
      return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h &&
             a.y + a.h >= b.y;
    };
    auto bounds = [&](Seg s) {
      return Rect{min(s.x, s.X), min(s.y, s.Y), fabs(s.x - s.X),
                  fabs(s.y - s.Y)};
    };
    for (int k = 0; k < count; k++) {
      auto s = segments[k];
      auto r = bounds(s);
      int axis = r.w > .001 ? 0 : 1;
      double pos = axis == 0 ? r.y : r.x;
      int fixed = lround((pos - (axis == 0 ? oy : ox)) / pitch);
      bool ongrid = abs((axis == 0 ? oy : ox) + fixed * pitch - pos) < .001;
      double lower = axis == 0 ? r.x : r.y,
             hi = axis == 0 ? r.x + r.w : r.y + r.h, zero = axis == 0 ? ox : oy;
      if (!ongrid) {
        addBlocks({r.x - 2, r.y - 2, r.w + 4, r.h + 4}, blocked);
        continue;
      }
      int l = max(0, int(floor((lower - zero) / pitch))),
          h = min((axis == 0 ? gridWidth : gridHeight) - 1,
                  int(ceil((hi - zero) / pitch)));
      for (int t = l; t <= h; t++) {
        int v = (axis == 0 ? fixed * gridWidth + t : t * gridWidth + fixed);
        if (v < 0 || v >= cellCount)
          continue;
        const double a = t * pitch + zero;
        auto &u = used[v];
        if (a > lower - .001 && a < hi + .001) {
          if (a > lower + .001)
            u.arms |= 1 << (axis + 2);
          if (a < hi - .001)
            u.arms |= 1 << axis;
        }
        if (a - lower >= 11.99 && hi - a >= 11.99 && u.straight < 0 &&
            incident[v].second == 0) {
          u.straight = axis;
        } else if (incident[v].second || a - lower < 12 || hi - a < 12)
          u.straight = -1;
        incident[v] = {k, incident[v].second + 1};
      }
    }
    vector<int> bridges;
    for (int v = 0; v < cellCount; v++)
      if (used[v].arms == 15)
        bridges.push_back(v);
    for (int v = 0; v < cellCount; v++)
      if (used[v].arms) {
        auto [id, nb] = incident[v];
        if (nb != 1 || used[v].straight < 0) {
          bridgeAllowed[v] = 0;
          continue;
        }
        double x = X(v), y = Y(v);
        Rect mask{x - 10, y - 11.5, 20, 12.5};
        for (int k = 0; k < count; k++)
          if (k != id && touch(mask, bounds(segments[k]))) {
            bridgeAllowed[v] = 0;
            break;
          }
        if (bridgeAllowed[v])
          for (int other : bridges)
            if (hypot(X(other) - x, Y(other) - y) < 20) {
              bridgeAllowed[v] = 0;
              break;
            }
      }
    int labels;
    cin >> labels;
    for (int k = 0; k < labels; k++) {
      Rect r;
      cin >> r.x >> r.y >> r.w >> r.h;
      addBlocks(r, blocked);
    }
    mt19937 rng(273);
    vector<Route> routes(edgeCount);
    int done = 0;
    for (int i = 0; i < edgeCount; i++) {
      auto r = findRoute(i, blocked, rng);
      if (r.sourcePort >= 0) {
        done++;
        routes[i] = r;
      }
    }
    cout << done << " " << edgeCount << " " << expanded << "\n";
    for (auto &r : routes) {
      cout << r.sourcePort << " " << r.targetPort << " " << r.profile << " "
           << r.center << " " << r.labelX << " " << r.labelY << " "
           << r.cells.size();
      for (int v : r.cells)
        cout << " " << v;
      cout << "\n";
    }

    cerr << "USED " << expanded << " DOCKS " << pool.size() << " REFS "
         << maxReferences << "\n";
    return 0;
  }
  mt19937 rng(argc > 1 ? atoi(argv[1]) : 273);
  int best = -1, historical = -1;
  vector<int> order(edgeCount);
  iota(order.begin(), order.end(), 0);
  vector<double> priority(edgeCount);
  auto start = chrono::steady_clock::now();
  vector<Route> retained(edgeCount), global(edgeCount);
  options.resize(edgeCount);
  // Keep route generation separate from route-bank selection for deterministic
  // retries.
  mt19937 selectionRandom(1621);
  auto first = [&](int i, int k) {
    auto &p = edges[i].p[k];
    if (p.empty())
      return 0;
    int x = 0, y = 0;
    for (auto q : p) {
      x += q.v % gridWidth;
      y += q.v / gridWidth;
    }
    return x / int(p.size()) + gridWidth * (y / int(p.size()));
  };
  for (int round = 0; round < 600; ++round) {
#ifdef LILY_ER_PORTS
#ifdef LILY_FLOW_PORTS
    flowOwner=-1;
#endif
    if (round >= erRounds) break;
    erPrep(cellCount);
#endif

    used = vector<Used>(cellCount);
    bridgeAllowed.assign(cellCount, 1);
    Mark blocked{vector<char>(cellCount), vector<unsigned>(cellCount), {}};
    vector<Route> routes(edgeCount);
    int done = 0;
    auto reserve = [&](int i, const Route &r) {
      for (int j = 0; j < (int)r.cells.size(); ++j) {
        int v = r.cells[j],
            in = j ? direction(r.cells[j - 1], v)
                   : edges[i].p[0][r.sourcePort].d,
            d = j + 1 < (int)r.cells.size()
                    ? direction(v, r.cells[j + 1])
                    : (edges[i].p[1][r.targetPort].d + 2) % 4;
        auto &u = used[v];
        int mask = (1 << ((in + 2) % 4)) | (1 << d);
        if (u.arms) {
          for (int dx = -2; dx <= 2; ++dx)
            for (int dy = -2; dy <= 2; ++dy) {
              int x = v % gridWidth + dx, y = v / gridWidth + dy;
              if (x >= 0 && x < gridWidth && y >= 0 && y < gridHeight &&
                  (hypot(dx * pitch, dy * pitch) < 20 ||
                   abs(dx * pitch) < 20 && abs(dy * pitch) < 16)) {
                bridgeAllowed[y * gridWidth + x] = 0;
              }
            }
        }
        u.straight =
            !u.arms && in == d && j && j + 1 < (int)r.cells.size() ? d % 2 : -1;
        u.arms |= mask;
      }
      auto c = edges[i].cuts[r.profile];
      addBlocks({r.labelX, r.labelY, c.w, c.h}, blocked);
      routes[i] = r;
      ++done;
    };
    vector<int> bad;
    for (int i = 0; i < edgeCount; i++)
      if (retained[i].sourcePort < 0)
        bad.push_back(i);
    vector<bool> removed(edgeCount);
    int goal = bad.empty() ? 0 : bad[rng() % bad.size()];
    int a = first(goal, 0), b = first(goal, 1);
    int tx[2] = {a % gridWidth, b % gridWidth},
        ty[2] = {a / gridWidth, b / gridWidth};
    bool restart = (round % 21 == 0);
    if (round % 11 == 10 && historical >= 0) {
      retained = global;
      best = historical;
    }
    bool focus = historical >= edgeCount - 8 && round % 5 != 0;
    if (focus) {
      retained = global;
      vector<int> missing, sel(edgeCount, -1);
      for (int i = 0; i < edgeCount; i++) {
        if (retained[i].sourcePort < 0)
          missing.push_back(i);
        else
          sel[i] = addChoice(i, retained[i]);
      }
      goal = missing[rng() % missing.size()];
      int winner = -1;
      double cost = 1e12;
      if (!options[goal].empty())
        for (int at : options[goal]) {
          int n = 0;
          for (int x : sel)
            n += choicesConflict(at, x);
          double c = n + uniform_real_distribution<double>(0, 1.6)(rng);
          if (c < cost) {
            cost = c;
            winner = at;
          }
        }
      if (winner >= 0) {
        reserve(goal, routeBank[winner].r);
        for (int i = 0; i < edgeCount; i++)
          if (sel[i] >= 0 && !choicesConflict(winner, sel[i]) &&
              uniform_real_distribution<double>(0, 1)(rng) > .04)
            reserve(i, retained[i]);
      } else {
        auto p0 = first(goal, 0), p1 = first(goal, 1);
        for (int i = 0; i < edgeCount; i++)
          if (sel[i] >= 0) {
            double md = 1e7;
            for (auto v : retained[i].cells)
              for (auto c : {p0, p1})
                md = min(md, pitch * (abs(c % gridWidth - v % gridWidth) +
                                      abs(c / gridWidth - v / gridWidth)));
            if (uniform_real_distribution<double>(0, 1)(rng) >
                .05 + .58 * exp(-md / 130))
              reserve(i, retained[i]);
          }
      }
    } else {
      for (int i = 0; i < edgeCount; i++)
        if (retained[i].sourcePort >= 0) {
          double near = 1e9;
          auto &r = retained[i];
          for (int v : r.cells)
            for (int k = 0; k < 2; k++)
              near = min(near, pitch * (abs(v % gridWidth - tx[k]) +
                                        abs(v / gridWidth - ty[k])));
          double chance = .08 + (.06 * (round % 4)) + .54 * exp(-near / 190);
          if (restart || uniform_real_distribution<double>(0, 1)(rng) < chance)
            removed[i] = true;
          else
            reserve(i, r);
        }
    }
    vector<pair<double, int>> keys;
    for (int i : order)
      if (routes[i].sourcePort < 0)
        keys.push_back({-priority[i] - (retained[i].sourcePort < 0 ? 12 : 0) -
                            uniform_real_distribution<double>(0, 16)(rng),
                        i});
    sort(keys.begin(), keys.end());
    for (auto [key, i] : keys) {
      auto r = findRoute(i, blocked, rng);
      if (r.sourcePort < 0) {
        priority[i] = min(28., priority[i] + 3);
        continue;
      }
      reserve(i, r);
      priority[i] *= .91;
    }
    for (int i = 0; i < edgeCount; i++)
      if (routes[i].sourcePort >= 0)
        addChoice(i, routes[i]);
    int accepted = 0;
    auto combined = combineRoutes(routes, selectionRandom, accepted);
    if (accepted > done) {
      routes = combined;
      done = accepted;
    }
    if (done >= best || done + 1 >= best && round % 5 == 3 || round % 21 == 0) {
      best = done;
      retained = routes;
    }
    if (done > historical) {
      historical = done;
      global = routes;
      cerr << "round " << round << " complete " << done << "/" << edgeCount
           << " expanded " << expanded << "\n";
      cout << done << " " << edgeCount << " " << round << "\n";
      for (auto &r : routes) {
        cout << r.sourcePort << " " << r.targetPort << " " << r.profile << " "
             << r.center << " " << r.labelX << " " << r.labelY << " "
             << r.cells.size();
        for (int v : r.cells)
          cout << " " << v;
        cout << "\n";
      }
      cout.flush();
    }
    if (done >= edgeCount - 1 || expanded >= remaining ||
        chrono::duration<double>(chrono::steady_clock::now() - start).count() >
            (argc > 2 ? atoi(argv[2]) : 28))
      break;
  }
  cerr << "USED " << expanded << " DOCKS " << pool.size() << " REFS "
       << maxReferences << "\n";
#ifdef LILY_FLOW_PORTS
  return 0;
#endif
}
