#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <random>
#include <vector>
using namespace std;
// Swaps stay inside their original boundary and use measured node footprints.
struct PanelSlot {
  int group;
  double x, y, width, height;
};
struct Relation {
  int a, b;
};
struct Point {
  double x, y;
};
double cross(Point a, Point b, Point c) {
  return fma(b.x - a.x, c.y - a.y, -((b.y - a.y) * (c.x - a.x)));
}
int main(int argc, char **argv) {
  int n, m;
  if (scanf("%d%d", &n, &m) != 2)
    return 1;
  if (n < 2 || n > 64 || m < 1 || m > 100)
    return 2;
  vector<PanelSlot> nodes(n);
  vector<Relation> edges(m);
  for (auto &v : nodes)
    scanf("%d%lf%lf%lf%lf", &v.group, &v.x, &v.y, &v.width, &v.height);
  for (auto &e : edges)
    scanf("%d%d", &e.a, &e.b);
  vector<int> slots(n), best;
  for (int i = 0; i < n; i++)
    slots[i] = i;
  mt19937 rng(atoi(argv[1]));
  uniform_real_distribution<double> unitInterval(0, 1);
  auto score = [&]() {
    double cost = 0;
    vector<pair<Point, Point>> lines;
    for (auto e : edges) {
      auto p = nodes[slots[e.a]], q = nodes[slots[e.b]];
      Point a{p.x, p.y}, b{q.x, q.y};
      double dx = q.x - p.x, dy = q.y - p.y, L = hypot(dx, dy);
      cost += L * .15;
      for (int j = 0; j < n; j++) {
        if (j == e.a || j == e.b)
          continue;
        auto v = nodes[slots[j]];
        double t =
            clamp(((v.x - p.x) * dx + (v.y - p.y) * dy) / (L * L), 0., 1.);
        double sx = fabs(v.x - (a.x + t * dx)), sy = fabs(v.y - (a.y + t * dy));
        if (sx < nodes[j].width * .58 && sy < nodes[j].height * .65)
          cost += 43 * (1 - sx / (nodes[j].width * .9)) *
                  (1 - sy / nodes[j].height);
      }
      for (auto [c, d] : lines)
        if (cross(a, b, c) * cross(a, b, d) < 0 &&
            cross(c, d, a) * cross(c, d, b) < 0)
          cost += 77;
      lines.push_back({a, b});
    }
    for (int j = 0; j < n; j++)
      for (int k = 0; k < j; k++) {
        auto a = nodes[slots[j]], b = nodes[slots[k]];
        if (a.group != b.group)
          continue;
        double x = (nodes[j].width + nodes[k].width) / 2 + 4 - abs(a.x - b.x),
               y = (nodes[j].height + nodes[k].height) / 2 + 4 - abs(a.y - b.y);
        if (x > 0 && y > 0)
          cost += 3000 + x * y;
      }
    return cost;
  };
  double current = score(), record = current;
  best = slots;
  for (int iteration = 0, draws = 0; iteration < 9000 && draws++ < 1000000;
       iteration++) {
    int a = rng() % n, b = rng() % n;
    if (a == b || nodes[a].group != nodes[b].group) {
      iteration--;
      continue;
    }
    swap(slots[a], slots[b]);
    double value = score(),
           temperature = 85 * exp(-5.0 * (iteration % 3000) / 3000.0);
    if (value < current ||
        unitInterval(rng) < exp((current - value) / temperature))
      current = value;
    else
      swap(slots[a], slots[b]);
    if (current < record) {
      record = current;
      best = slots;
    }
    if (iteration % 3000 == 2999) {
      slots = best;
      current = record;
    }
  }
  for (int k : best)
    printf("%d ", k);
  printf("\n");
}
