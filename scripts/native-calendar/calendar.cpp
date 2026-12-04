#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <numeric>
#include <queue>
#include <random>
#include <set>
#include <vector>
using namespace std;
struct P {
  double x, y;
};
struct R {
  double x, y, w, h;
};
struct S {
  double lo, hi, k;
  bool h;
};
struct E {
  int f, t;
  P a, b;
};
struct T {
  vector<P> p;
  vector<S> s;
  double length;
  double x0 = 0, x1 = 0, y0 = 0, y1 = 0;
};
// Keep candidate scans and A* state expansions under the same routing budget.
// Cheap port and obstacle checks use the independent grid preparation budget.
struct Work {
  long long expanded = 0, prepared = 0, routeCalls = 0, templateCandidates = 0,
            scoredCandidates = 0, localExpansions = 0;
  std::vector<int> perOwner;
  void report() const {
    std::cerr << "calendar-work " << expanded << " " << prepared << " "
              << routeCalls << " " << templateCandidates << " "
              << scoredCandidates << " " << localExpansions << "\n";
  }
  void failed() {
    report();
    std::exit(9);
  }
  void expand() {
    if (++expanded > 4'000'000) failed();
  }
  void prep(long long count = 1) {
    prepared += count;
    if (prepared > 240'000'000) failed();
  }
  void open(int id) {
    if (++routeCalls > 4'000 || ++perOwner[id] > 2'000) failed();
  }
};
Work work;
vector<R> bars, headers;
vector<E> edges;
double W, H, labelLeft;
const double eps = 1e-6;
double crossdist(P a, P b) { return fabs(a.x - b.x) + fabs(a.y - b.y); }
bool eq(P a, P b) { return crossdist(a, b) < eps; }
S seg(P a, P b) {
  bool h = a.y == b.y;
  double v = h ? a.x : a.y, z = h ? b.x : b.y;
  return {min(v, z), max(v, z), h ? a.y : a.x, h};
}
bool touch(S s, R r, double pad = 0) {
  return s.h ? (s.k >= r.y - pad && s.k <= r.y + r.h + pad &&
                s.hi >= r.x - pad && s.lo <= r.x + r.w + pad)
             : (s.k >= r.x - pad && s.k <= r.x + r.w + pad &&
                s.hi >= r.y - pad && s.lo <= r.y + r.h + pad);
}
bool inside(P p, R r, double pad) {
  return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad &&
         p.y <= r.y + r.h + pad;
}
struct Entry {
  double length;
  unsigned start, count;
};
// Orthogonal candidates alternate axes. Store one coordinate per bend and
// expand only candidates actually being compared or installed.
struct Bank {
  int id = -1, saved = -1, temporary = -1;
  T selected, scratch;
  vector<Entry> items;
  vector<double> knots;
  size_t size() const { return items.size(); }
  bool empty() const { return items.empty(); }
  void add(const P* p, unsigned n, double d) {
    Entry item{d, (unsigned)knots.size(), n - 2};
    for (unsigned k = 1; k < n - 1; k++)
      knots.push_back(k % 2 ? p[k].x : p[k].y);
    items.push_back(item);
  }
  void push_back(const T& t) { add(t.p.data(), t.p.size(), t.length); }
  void decode(int index, T& t) {
    auto it = items[index];
    const auto& e = edges[id];
    P cur = e.a;
    t.p.clear();
    t.s.clear();
    t.p.push_back(cur);
    t.x0 = t.x1 = cur.x;
    t.y0 = t.y1 = cur.y;
    t.length = it.length;
    for (unsigned k = 0; k <= it.count; k++) {
      P old = cur;
      if (k == it.count)
        cur = e.b;
      else if (k % 2)
        cur.y = knots[it.start + k];
      else
        cur.x = knots[it.start + k];
      t.p.push_back(cur);
      t.s.push_back(seg(old, cur));
      t.x0 = min(t.x0, cur.x);
      t.x1 = max(t.x1, cur.x);
      t.y0 = min(t.y0, cur.y);
      t.y1 = max(t.y1, cur.y);
    }
  }
  const T& operator[](int idx) {
    if (idx == saved) return selected;
    if (idx != temporary) {
      decode(idx, scratch);
      temporary = idx;
    }
    return scratch;
  }
  void select(int idx) {
    saved = idx;
    if (idx >= 0) decode(idx, selected);
  }
};
vector<Bank> bank;
vector<vector<int>> bx, by;
void indexBars() {
  bx.resize(int(W) / 16 + 3);
  by.resize(int(H) / 8 + 3);
  for (int i = 0; i < bars.size(); i++) {
    auto r = bars[i];
    for (int x = max(0, int((r.x - 3) / 16));
         x <= min(int(bx.size()) - 1, int((r.x + r.w + 3) / 16)); x++)
      bx[x].push_back(i);
    for (int y = max(0, int((r.y - 3) / 8));
         y <= min(int(by.size()) - 1, int((r.y + r.h + 3) / 8)); y++)
      by[y].push_back(i);
  }
}
void addCandidate(int id, std::initializer_list<P> in) {
  work.templateCandidates++;
  work.prep();
  P points[10];
  int n = 0;
  for (P q : in) {
    if (n > 0 && eq(points[n - 1], q)) continue;
    if (n > 1) {
      P a = points[n - 2], b = points[n - 1];
      if ((q.x == b.x && a.x == b.x) || (q.y == b.y && a.y == b.y)) {
        if ((b.x - a.x) * (q.x - b.x) + (b.y - a.y) * (q.y - b.y) < 0) return;
        --n;
      }
    }
    points[n++] = q;
  }
  if (n < 2 || points[1].x <= points[0].x || points[n - 1].x <= points[n - 2].x)
    return;
  const E& e = edges[id];
  double length = 0;
  for (int k = 0; k + 1 < n; k++) {
    P p = points[k];
    if (p.x < 10 || p.x > W - 10 || p.y < 12 || p.y > H - 8) return;
    auto s = seg(p, points[k + 1]);
    length += s.hi - s.lo;
    double step = s.h ? 8. : 16.;
    auto& bins = s.h ? by : bx;
    int pos = int(s.k / step);
    if (pos < 0 || pos >= bins.size()) return;
    for (int i : bins[pos]) {
      work.prep();
      if (k == 0 && i == e.f || k + 2 == n && i == e.t) continue;
      if (touch(s, bars[i], 2)) return;
    }
  }
  bank[id].add(points, n, length);
}

bool makep(int i, vector<P> raw, T& t) {
  vector<P> p;
  for (auto q : raw) {
    if (!p.empty() && eq(p.back(), q)) continue;
    if (p.size() > 1) {
      P a = p[p.size() - 2], b = p.back();
      if ((q.x == b.x && a.x == b.x) || (q.y == b.y && a.y == b.y)) {
        if ((b.x - a.x) * (q.x - b.x) + (b.y - a.y) * (q.y - b.y) < 0)
          return false;
        p.pop_back();
      }
    }
    p.push_back(q);
  }
  if (p.size() < 2 || p[1].x <= p[0].x || p.back().x <= p[p.size() - 2].x)
    return false;
  vector<S> s;
  double d = 0;
  for (int k = 0; k + 1 < p.size(); k++) {
    if (p[k].x < 10 || p[k].x > W - 10 || p[k].y < 12 || p[k].y > H - 8)
      return false;
    S a = seg(p[k], p[k + 1]);
    s.push_back(a);
    d += a.hi - a.lo;
    for (int n = 0; n < bars.size(); n++) {
      if ((k == 0 && n == edges[i].f) || (k + 2 == p.size() && n == edges[i].t))
        continue;
      if (touch(a, bars[n], 2)) return false;
    }
  }
  t = {std::move(p), std::move(s), d};
  t.x0 = t.x1 = t.p[0].x;
  t.y0 = t.y1 = t.p[0].y;
  for (auto a : t.p) {
    t.x0 = min(t.x0, a.x);
    t.x1 = max(t.x1, a.x);
    t.y0 = min(t.y0, a.y);
    t.y1 = max(t.y1, a.y);
  }
  return true;
}
bool nearBridge(S a, P p) { return touch(a, {p.x - 11, p.y - 12, 22, 17}, 1); }
double paircost(int i, const T& a, int j, const T& b, vector<P>& crosses) {
  if (a.x1 < b.x0 - .51 || b.x1 < a.x0 - .51 || a.y1 < b.y0 - .51 ||
      b.y1 < a.y0 - .51)
    return 0;
  double cost = 0;
  for (int x = 0; x < a.s.size(); x++)
    for (int y = 0; y < b.s.size(); y++) {
      S u = a.s[x], v = b.s[y];
      if (u.h == v.h) {
        if (fabs(u.k - v.k) < 0.51 &&
            min(u.hi, v.hi) >= max(u.lo, v.lo) - 0.001)
          cost += 1000;
        continue;
      }
      S h = u.h ? u : v, vs = u.h ? v : u;
      P z{vs.k, h.k};
      if (z.x < h.lo || z.x > h.hi || z.y < vs.lo || z.y > vs.hi) continue;
      if (min({z.x - h.lo, h.hi - z.x, z.y - vs.lo, vs.hi - z.y}) < 10) {
        cost += 180;
        continue;
      }
      bool bad = false;
      for (auto r : bars)
        if (inside(z, {r.x - 10, r.y - 5, r.w + 20, r.h + 18}, 0)) {
          bad = true;
          break;
        }
      for (auto r : headers)
        if (inside(z, {r.x - 10, r.y - 5, r.w + 20, r.h + 18}, 0)) {
          bad = true;
          break;
        }
      for (int k = 0; k < a.s.size(); k++)
        if (k != x && nearBridge(a.s[k], z)) bad = true;
      for (int k = 0; k < b.s.size(); k++)
        if (k != y && nearBridge(b.s[k], z)) bad = true;
      if (bad) cost += 120;
      crosses.push_back(z);
      cost += 0.02;
    }
  return cost;
}
vector<bool> pinned;
vector<R> reserv;
struct ActiveCross {
  int i, j;
  P p;
};
vector<ActiveCross> activeCrossings;
vector<int> choice;
vector<vector<P>> crossing;
int edgeIndex(int i, int j) {
  if (i > j) swap(i, j);
  return i * edges.size() + j;
}
double evaluate(int i, const T& t, double stop, bool extra,
                vector<int>* trouble = nullptr) {
  work.scoredCandidates++;
  work.expand();
  double cost = 0;
  for (int j = 0; j < edges.size(); j++)
    if (i != j && pinned[j])
      for (auto line : t.s)
        if (touch(line, reserv[j], 5.01)) {
          cost += 1000;
          break;
        }
  vector<P> all;
  for (int j = 0; j < edges.size(); j++)
    if (j != i && choice[j] >= 0) {
      vector<P> z;
      double v = paircost(i, t, j, bank[j][choice[j]], z);
      cost += v;
      if (trouble && v >= 10) (*trouble)[j]++;
      all.insert(all.end(), z.begin(), z.end());
      if (cost > stop) return cost;
    }
  if (!extra) return cost;
  for (const auto& c : activeCrossings) {
    if (c.i == i || c.j == i) continue;
    P b = c.p;
    if (b.x < t.x0 - 22 || b.x > t.x1 + 22 || b.y < t.y0 - 22 ||
        b.y > t.y1 + 22)
      continue;
    for (auto s : t.s)
      if (nearBridge(s, b)) {
        cost += 75;
        break;
      }
    for (auto z : all)
      if (hypot(z.x - b.x, z.y - b.y) < 21 ||
          (abs(z.x - b.x) <= 21 && abs(z.y - b.y) <= 16))
        cost += 75;
    if (cost > stop) return cost;
  }
  for (int j = 0; j < edges.size(); j++)
    if (j != i && choice[j] >= 0) {
      const T& q = bank[j][choice[j]];
      for (auto z : all) {
        if (z.x < q.x0 - 13 || z.x > q.x1 + 13 || z.y < q.y0 - 19 ||
            z.y > q.y1 + 19)
          continue;
        bool crossingHere = false;
        for (auto s : q.s)
          if (inside(z,
                     s.h ? R{s.lo, s.k, s.hi - s.lo, 0}
                         : R{s.k, s.lo, 0, s.hi - s.lo},
                     0)) {
            crossingHere = true;
            break;
          }
        if (!crossingHere)
          for (auto s : q.s)
            if (nearBridge(s, z)) {
              cost += 75;
              break;
            }
      }
    }
  for (int j = 0; j < all.size(); j++)
    for (int k = 0; k < j; k++)
      if (hypot(all[k].x - all[j].x, all[k].y - all[j].y) < 21 ||
          (abs(all[k].x - all[j].x) <= 21 && abs(all[k].y - all[j].y) <= 16))
        cost += 75;
  return cost;
}
void install(int i, int b) {
  choice[i] = b;
  bank[i].select(b);
  activeCrossings.erase(
      remove_if(activeCrossings.begin(), activeCrossings.end(),
                [&](const ActiveCross& c) { return c.i == i || c.j == i; }),
      activeCrossings.end());
  for (int j = 0; j < edges.size(); j++)
    if (i != j) {
      auto& c = crossing[edgeIndex(i, j)];
      c.clear();
      if (choice[i] >= 0 && choice[j] >= 0)
        paircost(i, bank[i][b], j, bank[j][choice[j]], c);
      for (auto p : c) activeCrossings.push_back({i, j, p});
    }
}
bool labelPossible(int, const T&, const vector<R>&, const vector<R>&,
                   const vector<pair<int, S>>&, R&);
struct Event {
  double lo, hi;
  bool cross;
};
struct Vtx {
  double f;
  int k;
  bool operator<(Vtx const& o) const { return f > o.f; }
};
// Generate a local continuous route between the exact two task ports.
bool routed(int owner, mt19937& rng, int round, T& out,
            bool requireLabel = false) {
  work.open(owner);
  auto a = edges[owner].a, b = edges[owner].b;
  vector<double> xs{a.x, b.x}, ys{a.y, b.y};
  double delta = 13.5 + (round % 4) * .7,
         shift = 2.3 + ((owner * 23 + round * 7) % 12);
  for (double x = 13 + shift; x < W - 8; x += delta) xs.push_back(x);
  for (double y = 13 + fmod(shift * 2.7, 10.); y < H - 8; y += delta - 1.4)
    ys.push_back(y);
  if (requireLabel) {
    for (auto r : bars) {
      for (double d : {-5., -3., 3., 5.}) {
        xs.push_back(r.x + d);
        xs.push_back(r.x + r.w + d);
        ys.push_back(r.y + d);
        ys.push_back(r.y + r.h + d);
      }
    }
    for (auto pt : bank[owner][choice[owner]].p) {
      xs.push_back(pt.x);
      ys.push_back(pt.y);
    }
  }
  auto order = [](vector<double>& v) {
    sort(v.begin(), v.end());
    v.erase(unique(v.begin(), v.end(),
                   [](double a, double b) { return abs(a - b) < .01; }),
            v.end());
  };
  order(xs);
  order(ys);
  int nx = xs.size(), ny = ys.size();
  work.prep(static_cast<long long>(nx) * ny);
  vector<S> old;
  vector<P> bridges;
  for (int j = 0; j < edges.size(); j++)
    if (j != owner && choice[j] >= 0) {
      const T& q = bank[j][choice[j]];
      old.insert(old.end(), q.s.begin(), q.s.end());
      for (int k = j + 1; k < edges.size(); k++)
        if (k != owner && choice[k] >= 0)
          for (auto p : crossing[edgeIndex(j, k)]) bridges.push_back(p);
    }
  auto range = [](double a, double b, double v) {
    return v >= a - eps && v <= b + eps;
  };
  auto axis = [&](double k, bool h) {
    vector<Event> events;
    auto rect = [&](R r, double pad) {
      if (range(h ? r.y - pad : r.x - pad,
                h ? r.y + r.h + pad : r.x + r.w + pad, k))
        events.push_back({h ? r.x - pad : r.y - pad,
                          h ? r.x + r.w + pad : r.y + r.h + pad, false});
    };
    for (auto r : bars) rect(r, 2);
    for (int j = 0; j < edges.size(); j++)
      if (j != owner && pinned[j]) rect(reserv[j], 6);
    for (auto br : bridges) rect({br.x - 11, br.y - 12, 22, 17}, .5);
    for (int i = 0; i < old.size(); i++) {
      auto e = old[i];
      if (e.h == h) {
        if (abs(k - e.k) < 2.05) events.push_back({e.lo - 1, e.hi + 1, false});
        continue;
      }
      if (k < e.lo - .1 || k > e.hi + .1) continue;
      P z = h ? P{e.k, k} : P{k, e.k};
      bool legal = min(abs(k - e.lo), abs(k - e.hi)) >= 10;
      if (legal)
        for (auto r : bars)
          if (inside(z, {r.x - 10, r.y - 5, r.w + 20, r.h + 17}, 0)) {
            legal = false;
            break;
          }
      if (legal)
        for (auto r : headers)
          if (inside(z, {r.x - 10, r.y - 5, r.w + 20, r.h + 17}, 0)) {
            legal = false;
            break;
          }
      if (legal)
        for (auto br : bridges)
          if (hypot(z.x - br.x, z.y - br.y) < 21 ||
              (abs(z.x - br.x) < 22 && abs(z.y - br.y) < 16)) {
            legal = false;
            break;
          }
      if (legal)
        for (int j = 0; j < old.size(); j++)
          if (i != j && nearBridge(old[j], z)) {
            legal = false;
            break;
          }
      events.push_back({e.k, e.k, legal});
    }
    sort(events.begin(), events.end(),
         [](auto l, auto r) { return l.lo < r.lo; });
    return events;
  };
  vector<vector<Event>> xev, yev;
  for (auto x : xs) xev.push_back(axis(x, false));
  for (auto y : ys) yev.push_back(axis(y, true));
  // Actual endpoint at a day boundary is allowed to touch its own task.
  auto stub = [&](P p, double x, int bar) {
    S s = seg(p, {x, p.y});
    for (int n = 0; n < bars.size(); n++)
      if (n != bar && touch(s, bars[n], 2)) return false;
    for (auto q : old) {
      if (q.h) {
        if (abs(q.k - s.k) < 1 && min(q.hi, s.hi) > max(q.lo, s.lo) - .2)
          return false;
      } else if (range(s.lo, s.hi, q.k) && range(q.lo, q.hi, s.k))
        return false;
    }
    for (auto z : bridges)
      if (nearBridge(s, z)) return false;
    return true;
  };
  auto ix = [&](const vector<double>& v, double q) {
    return int(lower_bound(v.begin(), v.end(), q - .01) - v.begin());
  };
  int ay = ix(ys, a.y), by = ix(ys, b.y);
  vector<R> claimMask;
  vector<pair<int, S>> claimLines;
  for (auto s : old) claimLines.push_back({-1, s});
  for (auto p : bridges) claimMask.push_back({p.x - 11, p.y - 13, 22, 18});
  vector<vector<double>> registeredX(nx), registeredY(ny);
  if (requireLabel)
    for (int direction = 0; direction < 2; direction++) {
      auto& co = direction ? ys : xs;
      auto& ranges = direction ? registeredY : registeredX;
      for (int q = 0; q < co.size(); q++) {
        for (double v = direction ? labelLeft + 10. : 29.;
             v < (direction ? W - 7 : H - 7); v += 7) {
          T t;
          t.s.push_back({v, v + 0.01, co[q], bool(direction)});
          R lab;
          if (labelPossible(owner, t, {}, claimMask, claimLines, lab))
            ranges[q].push_back(v);
        }
      }
    }
  auto key = [&](int x, int y, int d, bool has = false) {
    return ((y * nx + x) * 2 + d) + (has ? nx * ny * 2 : 0);
  };
  vector<double> costs(nx * ny * 4, 1e20);
  vector<int> prev(nx * ny * 4, -1);
  priority_queue<Vtx> Q;
  for (int x = 0; x < nx; x++)
    if (xs[x] - a.x >= 8 && xs[x] - a.x <= 155 &&
        stub(a, xs[x], edges[owner].f)) {
      auto k = key(x, ay, 0);
      costs[k] = xs[x] - a.x;
      Q.push({costs[k] + abs(xs[x] - b.x) + abs(a.y - b.y), k});
    }
  vector<bool> ends(nx);
  for (int x = 0; x < nx; x++)
    ends[x] = b.x - xs[x] >= 8 && b.x - xs[x] <= 155 &&
              stub(b, xs[x], edges[owner].t);
  // A bend requires clear horizontal and vertical channels. Build components of
  // these channels before A*: isolated endpoints cannot share any legal route.
  struct Components {
    vector<int> parents;
    int create() {
      int id = parents.size();
      parents.push_back(id);
      return id;
    }
    int find(int i) {
      while (parents[i] != i) {
        parents[i] = parents[parents[i]];
        i = parents[i];
      }
      return i;
    }
    void unite(int a, int b) {
      a = find(a);
      b = find(b);
      if (a != b) parents[a] = b;
    }
  } connected;
  auto channels = [&](const vector<double>& coords,
                      const vector<Event>& events) {
    vector<pair<double, double>> stop;

    for (auto ev : events)
      if (!ev.cross) stop.push_back({ev.lo - .0001, ev.hi + .0001});

    sort(stop.begin(), stop.end());
    vector<pair<double, double>> segments;
    for (auto span : stop) {
      if (!segments.empty() && segments.back().second >= span.first)
        segments.back().second = max(segments.back().second, span.second);
      else
        segments.push_back(span);
    }
    vector<int> output(coords.size(), -1);
    int closed = 0, run = connected.create();
    for (int k = 0; k < coords.size(); k++) {
      const double pos = coords[k];
      while (closed < segments.size() && segments[closed].second < pos) {
        closed++;
        run = connected.create();
      }
      if (closed < segments.size() && segments[closed].first <= pos) continue;

      output[k] = run;
    }
    return output;
  };
  vector<vector<int>> hChan, vChan;
  for (int y = 0; y < ny; y++) hChan.push_back(channels(xs, yev[y]));
  for (int x = 0; x < nx; x++) vChan.push_back(channels(ys, xev[x]));
  for (int x = 0; x < nx; x++)
    for (int y = 0; y < ny; y++)
      if (hChan[y][x] >= 0 && vChan[x][y] >= 0)
        connected.unite(hChan[y][x], vChan[x][y]);
  set<int> goals;
  for (int x = 0; x < nx; x++)
    if (ends[x] && vChan[x][by] >= 0)
      goals.insert(connected.find(vChan[x][by]));
  bool reachable = false;
  for (int x = 0; x < nx; x++)
    if (costs[key(x, ay, 0)] < 1e19 && vChan[x][ay] >= 0 &&
        goals.count(connected.find(vChan[x][ay]))) {
      reachable = true;
      break;
    }
  if (!reachable) return false;
  int found = -1, exp = 0;
  while (!Q.empty() && ++exp < 64000) {
    work.prep();
    auto [f, k] = Q.top();
    Q.pop();
    bool has = k >= nx * ny * 2;
    int d = k % 2, y = k / (nx * 2) % ny, x = (k / 2) % nx;
    if (f > costs[k] + abs(xs[x] - b.x) + abs(ys[y] - b.y) + .01) continue;
    work.localExpansions++;
    work.expand();
    if (y == by && d == 1 && ends[x] && (!requireLabel || has)) {
      found = k;
      break;
    }
    bool h = d == 1;
    double origin = h ? xs[x] : ys[y];
    auto& ev = h ? yev[y] : xev[x];
    int pos = h ? x : y, n = h ? nx : ny;
    auto& vs = h ? xs : ys;
    for (int sign : {-1, 1}) {
      double stop = sign > 0 ? 1e6 : -1e6;
      vector<double> cr;
      for (auto event : ev) {
        if (event.hi < origin - .0001 && sign > 0 ||
            event.lo > origin + .0001 && sign < 0)
          continue;
        if (!event.cross) {
          double nearest =
              sign > 0 ? max(event.lo, origin) : min(event.hi, origin);
          if (sign > 0)
            stop = min(stop, nearest);
          else
            stop = max(stop, nearest);
        } else if (abs(event.lo - origin) < 11) {
          stop = origin;
          break;
        } else {
          cr.push_back(event.lo);
        }
      }
      for (int j = pos + sign; j >= 0 && j < n; j += sign) {
        double end = vs[j];
        if ((end - stop) * sign >= -.01) break;
        double dist = abs(end - origin);
        if (dist < 5) continue;
        bool hit = false;
        int count = 0;
        double last = -1e7;
        for (auto c : cr) {
          if (!range(min(origin, end), max(origin, end), c)) continue;
          if (abs(end - c) < 11 || (c - last) < 21) {
            hit = true;
            break;
          }
          last = c;
          count++;
        }
        if (hit) continue;
        bool nxt = has;
        if (requireLabel && !nxt) {
          auto& vs = h ? registeredY[y] : registeredX[x];
          auto it = lower_bound(vs.begin(), vs.end(), min(origin, end) + 8);
          if (it != vs.end() && *it <= max(origin, end) - 8) nxt = true;
        }
        int xx = h ? j : x, yy = h ? y : j, kk = key(xx, yy, 1 - d, nxt);
        double nc = costs[k] + dist + 17 + count * 42;
        if (nc < costs[kk] - .001) {
          costs[kk] = nc;
          prev[kk] = k;
          Q.push({nc + abs(xs[xx] - b.x) + abs(ys[yy] - b.y), kk});
        }
      }
    }
  }
  if (found < 0) return false;
  vector<P> path{b};
  while (found >= 0) {
    path.push_back({xs[(found / 2) % nx], ys[found / (2 * nx) % ny]});
    found = prev[found];
  }
  path.push_back(a);
  reverse(path.begin(), path.end());
  return makep(owner, path, out);
}

bool labelPossible(int owner, const T& path, const vector<R>& placed,
                   const vector<R>& masks, const vector<pair<int, S>>& lines,
                   R& label) {
  double w = owner < 26 ? 14 : 22, h = 18;
  auto hit = [](R a, R b, double pad) {
    return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad &&
           a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
  };
  for (S s : path.s)
    for (double c = s.lo - 4; c <= s.hi + 4; c += 3)
      for (double off :
           vector<double>{-.5 * (s.h ? h : w), 0., -(s.h ? h : w), 2., -2., 4.,
                          -(s.h ? h : w) - 4., 6., -(s.h ? h : w) - 6., 8.,
                          -(s.h ? h : w) - 8.}) {
        R r =
            s.h ? R{c - w / 2, s.k + off, w, h} : R{s.k + off, c - h / 2, w, h};
        if (r.x < labelLeft || r.x + r.w > W - 8 || r.y < 32 ||
            r.y + r.h > H - 2)
          continue;
        bool bad = false;
        for (auto n : bars)
          if (hit(n, r, 6)) {
            bad = true;
            break;
          }
        if (!bad)
          for (auto g : headers) {
            g.h = 38;
            if (hit(g, r, 3)) {
              bad = true;
              break;
            }
          }
        if (!bad)
          for (auto t : masks)
            if (hit(t, r, 3)) {
              bad = true;
              break;
            }
        if (!bad)
          for (auto t : placed)
            if (hit(t, r, 6)) {
              bad = true;
              break;
            }
        if (!bad)
          for (auto [j, l] : lines)
            if (j != owner && touch(l, r, 5.01)) {
              bad = true;
              break;
            }
        if (!bad) {
          label = r;
          return true;
        }
      }
  return false;
}
// Visible aliases use their own line and avoid every foreign line and bridge.
vector<R> finalLabels;
vector<int> missingLabels(vector<R>& placed) {
  vector<pair<int, S>> ln;
  vector<R> masks;
  vector<int> ord(edges.size());
  iota(ord.begin(), ord.end(), 0);
  sort(ord.begin(), ord.end(), [&](int a, int b) {
    return bank[a][choice[a]].length < bank[b][choice[b]].length;
  });
  for (int i : ord) {
    for (auto s : bank[i][choice[i]].s) ln.push_back({i, s});
    for (int j = i + 1; j < edges.size(); j++)
      for (auto p : crossing[edgeIndex(i, j)])
        masks.push_back({p.x - 11, p.y - 13, 22, 18});
  }
  finalLabels.resize(edges.size());
  for (int i : ord)
    if (pinned[i]) {
      placed.push_back(reserv[i]);
      finalLabels[i] = reserv[i];
    }
  vector<int> miss;
  for (int i : ord) {
    if (pinned[i]) continue;
    R r;
    if (!labelPossible(i, bank[i][choice[i]], placed, masks, ln, r))
      miss.push_back(i);
    else {
      placed.push_back(r);
      finalLabels[i] = r;
    }
  }
  return miss;
}
bool polishLabels(vector<int> miss, mt19937& rng) {
  for (int id : miss) {
    int prior = choice[id];
    for (int round = 0; round < 4; round++) {
      T p;
      if (!routed(id, rng, round, p, true) || evaluate(id, p, 1., true) >= 1)
        continue;
      bank[id].push_back(p);
      install(id, bank[id].size() - 1);
      vector<R> labels;
      if (missingLabels(labels).size() < miss.size()) {
        return true;
      }
      install(id, prior);
    }
    auto base = bank[id][prior];
    vector<T> candidates;
    for (int s = 0; s < base.s.size(); s++) {
      auto l = base.s[s];
      double len = l.hi - l.lo;
      if (len < 10) continue;
      auto a = base.p[s], b = base.p[s + 1];
      double sign = l.h ? (b.x > a.x ? 1 : -1) : (b.y > a.y ? 1 : -1);
      for (double u : {.05, .24, .45})
        for (double v : {.55, .76, .95})
          for (int shift = -165; shift <= 165; shift += 7) {
            if (abs(shift) < 9) continue;
            auto copy = base.p;
            P p = l.h ? P{a.x + sign * len * u, a.y}
                      : P{a.x, a.y + sign * len * u};
            P q = l.h ? P{a.x + sign * len * v, a.y}
                      : P{a.x, a.y + sign * len * v};
            auto f = p, g = q;
            if (l.h)
              f.y += shift, g.y += shift;
            else
              f.x += shift, g.x += shift;
            copy.insert(copy.begin() + s + 1, {p, f, g, q});
            T t;
            if (makep(id, copy, t)) candidates.push_back(t);
          }
    }
    for (auto& t : candidates) {
      if (evaluate(id, t, 1., true) >= 1) continue;
      bank[id].push_back(std::move(t));
      install(id, bank[id].size() - 1);
      vector<R> labels;
      auto next = missingLabels(labels);
      if (next.size() < miss.size()) {
        return true;
      }
      install(id, prior);
    }
    for (int z = 0; z < bank[id].size(); z++) {
      int x = (z + prior + 1) % bank[id].size();
      auto& t = bank[id][x];
      if (evaluate(id, t, 1., true) >= 1) continue;
      install(id, x);
      vector<R> labels;
      auto next = missingLabels(labels);
      if (next.size() < miss.size()) {
        return true;
      }
      install(id, prior);
    }
  }
  return false;
}

bool reserveOwner(int i) {
  int best = 100000000, sel = -1;
  R selected;
  vector<R> fixed;
  for (int j = 0; j < edges.size(); j++)
    if (j != i && pinned[j]) fixed.push_back(reserv[j]);
  int old = choice[i];
  vector<pair<int, S>> ln;
  for (int j = 0; j < edges.size(); j++)
    if (j != i)
      for (auto s : bank[j][choice[j]].s) ln.push_back({j, s});
  int attempts = 0;
  for (int z = -1; z < int(bank[i].size()) && attempts < 2600; z++) {
    int v = z < 0 ? old : static_cast<unsigned>(z * 607) % bank[i].size();
    const T& t = bank[i][v];
    if (z >= 0 && z == old) continue;
    R l;
    vector<R> ban;
    for (int option = 0; option < 3; option++) {
      if (!labelPossible(i, t, fixed, ban, {}, l)) break;
      ban.push_back(l);
      int num = 0;
      for (auto [j, s] : ln)
        if (touch(s, l, 6)) {
          num++;
          if (pinned[j]) num += 200;
        }
      int risk = evaluate(i, t, best, true);
      int cost = risk + num * 400 + int(t.length / 45);
      if (cost < best) {
        best = cost;
        sel = v;
        selected = l;
      }
      attempts++;
    }
  }
  if (sel < 0) return false;
  install(i, sel);
  pinned[i] = true;
  reserv[i] = selected;
  return true;
}

// Try short templates first, then repair conflicting owners with local search.
int main(int argc, char** argv) {
  int N, G, Ecnt;
  if (!(cin >> W >> H >> N >> G >> Ecnt >> labelLeft) || W <= 64 || W > 1920 ||
      H <= 70 || H > 1080 || N < 1 || N > 80 || G < 1 || G > 8 || Ecnt < 1 ||
      Ecnt > 120 || labelLeft < 0 || labelLeft >= W)
    return 2;
  bars.resize(N);
  headers.resize(G);
  edges.resize(Ecnt);
  for (auto& r : bars) cin >> r.x >> r.y >> r.w >> r.h;
  for (auto& r : headers) cin >> r.x >> r.y >> r.w >> r.h;
  for (auto& e : edges) cin >> e.f >> e.t >> e.a.x >> e.a.y >> e.b.x >> e.b.y;
  if (!cin || any_of(edges.begin(), edges.end(), [N](auto e) {
        return e.f < 0 || e.t < 0 || e.f >= N || e.t >= N;
      }))
    return 2;
  work.perOwner.resize(Ecnt);
  bank.resize(Ecnt);
  indexBars();
  mt19937 rng(argc > 1 ? atoi(argv[1]) : 18);
  for (int i = 0; i < Ecnt; i++) {
    auto [f, t, a, b] = edges[i];
    auto& v = bank[i];
    v.id = i;
    auto add = [&](std::initializer_list<P> p) { addCandidate(i, p); };
    if (a.y == b.y) add({a, b});
    for (double x = a.x + 10; x < b.x - 8; x += 10)
      add({a, {x, a.y}, {x, b.y}, b});
    for (int k = 0; k < 35000; k++) {
      double sx = a.x + 10 + (rng() % 12) * 8 + (i % 4) * 1.5,
             tx = b.x - 10 - (rng() % 12) * 8 - ((i + 2) % 4) * 1.5,
             hy = 16 + (rng() % (int(H) - 36));
      if (k % 4 == 0) hy = (a.y + b.y) / 2 + (int(rng() % 9) - 4) * 8;
      add({a, {sx, a.y}, {sx, hy}, {tx, hy}, {tx, b.y}, b});
    }
    for (int k = 0; k < 100000; k++) {
      double sx = a.x + 10 + (rng() % 9) * 7 + (i % 4),
             tx = b.x - 10 - (rng() % 9) * 7 - (i % 4),
             h1 = a.y + (int(rng() % 19) - 9) * 8,
             h2 = b.y + (int(rng() % 19) - 9) * 8;
      double x = min(a.x, b.x) - 210 + rng() % (int(abs(b.x - a.x)) + 421);
      add({a, {sx, a.y}, {sx, h1}, {x, h1}, {x, h2}, {tx, h2}, {tx, b.y}, b});
    }
    sort(v.items.begin(), v.items.end(),
         [](auto& a, auto& b) { return a.length < b.length; });
    if (v.empty()) {
      work.report();  // All candidates failed. The fallback retains the unused budget.
      return 3;
    }
  }
  pinned.assign(Ecnt, false);
  reserv.resize(Ecnt);
  choice.assign(Ecnt, -1);
  crossing.resize(Ecnt * Ecnt);
  vector<int> ids(Ecnt);
  iota(ids.begin(), ids.end(), 0);
  sort(ids.begin(), ids.end(),
       [&](int a, int b) { return bank[a].size() < bank[b].size(); });
  vector<int> best;
  double record = 1e10;
  unsigned long loops = 0;
  auto scan = [&](int i, int n, double noise, bool extra) {
    auto& v = bank[i];
    int sel = choice[i] >= 0 ? choice[i] : 0;
    double minScore =
        evaluate(i, v[sel], 1e10, extra) + v[sel].length * .000008;
    for (int k = 0; k < n; k++) {
      int j = k < 15 ? k % v.size()
                     : ((k % 3) ? rng() % v.size()
                                : rng() % min(v.size(), size_t(1500)));
      auto& t = v[j];
      double score = evaluate(i, t, minScore + noise, extra) +
                     t.length * .000008 + double(rng() % 1000) * noise / 1000;
      if (score < minScore) {
        minScore = score;
        sel = j;
        if (score < .009) break;
      }
    }
    install(i, sel);
  };
  for (int i : ids) {
    T p;
    if (routed(i, rng, 0, p)) {
      bank[i].push_back(p);
      install(i, bank[i].size() - 1);
    } else
      scan(i, 600, 0, true);
  }
  auto started = chrono::steady_clock::now();
  int hold = 0;
  bool solved = false;
  while (
      loops < 2000 &&
      chrono::duration<double>(chrono::steady_clock::now() - started).count() <
          ((argc > 2) ? atoi(argv[2]) : 30)) {
    vector<int> bad;
    double sum = 0;
    for (int i : ids) {
      double r = evaluate(i, bank[i][choice[i]], 1e10, true);
      sum += r;
      if (r >= 1) bad.push_back(i);
    }
    if (bad.empty()) {
      vector<R> labels;
      auto miss = missingLabels(labels);
      if (!miss.empty()) {
        if (polishLabels(miss, rng)) {
          loops++;
          continue;
        }
        for (int i : miss)
          if (!pinned[i] && reserveOwner(i)) {
            bad.clear();
            break;
          }
        if (bad.empty()) {
          loops++;
          continue;
        }
        for (auto i : miss) bad.push_back(i);
        sum += miss.size() * 70;
      }
    }
    if (sum < record) {
      record = sum;
      best = choice;
      hold = 0;
      if (bad.empty()) {
        cout << "{\"paths\":[";
        for (int i = 0; i < Ecnt; i++) {
          if (i) cout << ",";
          cout << "[";
          bool first = true;
          for (P v : bank[i][choice[i]].p) {
            if (!first) cout << ",";
            first = false;
            cout << "[" << v.x << "," << v.y << "]";
          }
          cout << "]";
        }
        cout << "],\"labels\":[";
        for (int i = 0; i < Ecnt; i++) {
          if (i) cout << ",";
          R r = finalLabels[i];
          cout << "[" << r.x << "," << r.y << "," << r.w << "," << r.h << "]";
        }
        cout << "]}";
        solved = true;
        break;
      }
    } else if (++hold % 8 == 0) {
      for (int j = 0; j < (hold % 24 == 0 ? 6 : 2); j++) {
        int i = ids[rng() % ids.size()];
        if (!pinned[i]) {
          install(i, rng() % bank[i].size());
          bad.push_back(i);
        }
      }
    }
    shuffle(bad.begin(), bad.end(), rng);
    if (loops % 9 == 8)
      for (int i : ids)
        if (rng() % 4 == 0) bad.push_back(i);
    for (int i : bad) {
      if (pinned[i]) continue;
      T p;
      double previous = evaluate(i, bank[i][choice[i]], 1e10, true);
      if (previous >= 1 && routed(i, rng, loops % 9, p) &&
          evaluate(i, p, previous, true) < previous) {
        bank[i].push_back(p);
        install(i, bank[i].size() - 1);
      } else
        scan(i, 200, .18, true);
    }
    loops++;
  }
  work.report();
  return solved ? 0 : 3;
}
