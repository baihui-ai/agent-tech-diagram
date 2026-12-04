// Place measured glyphs on equal-pitch centers. Score source-to-target length
// and proper intersections. A swap changes only edges incident to its two
// nodes.
namespace flowplacement {
struct Edge {
  int from, to;
};
struct Point {
  int x, y;
};
struct Placement {
  int nodeCount, edgeCount, columns, rows, slotCount;
  double xPitch, yPitch;
  long long inspected = 0;
  std::vector<Edge> edges;
  std::vector<Point> centers;
  std::vector<int> slotOfNode;
  std::vector<std::vector<int>> incident;

  static int orientation(Point p, Point q, Point r) {
    return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  }
  double cost(const std::vector<int> &changed) {
    double score = 0;
    for (int index : changed) {
      auto [from, to] = edges[index];
      auto p = centers[slotOfNode[from]], q = centers[slotOfNode[to]];
      int dx = std::abs(q.x - p.x), dy = std::abs(q.y - p.y);
      score += std::hypot(dx * xPitch, dy * yPitch) * .1 + 18 * (dx + dy - 1);
      if (dx == 0 || dy == 0)
        score += 30 * (dx + dy - 1);
      for (int j = 0; j < edgeCount; j++) {
        inspected++;
        if (j == index)
          continue;
        auto [a, b] = edges[j];
        if (from == a || from == b || to == a || to == b)
          continue;
        auto u = centers[slotOfNode[a]], v = centers[slotOfNode[b]];
        if (orientation(p, q, u) * orientation(p, q, v) < 0 &&
            orientation(u, v, p) * orientation(u, v, q) < 0)
          score += 90;
      }
    }
    return score;
  }

  bool read() {
    double width, height;
    if (std::scanf("%d%d%lf%lf%d", &nodeCount, &edgeCount, &width, &height,
                   &columns) != 5 ||
        nodeCount < 1 || nodeCount > 80 || edgeCount < 1 || edgeCount > 100 ||
        columns < 1 || columns > nodeCount || !std::isfinite(width) ||
        !std::isfinite(height) || width < 100 || width > 8000 || height < 100 ||
        height > 2000)
      return false;
    rows = (nodeCount + columns - 1) / columns;
    slotCount = rows * columns;
    for (int i = 0; i < nodeCount; i++) {
      double w, h;
      if (std::scanf("%lf%lf", &w, &h) != 2 || !std::isfinite(w) ||
          !std::isfinite(h) || w <= 0 || h <= 0 ||
          w + 10 > (width - 16) / columns || h + 10 > (height - 16) / rows)
        return false;
    }
    edges.resize(edgeCount);
    incident.resize(nodeCount);
    for (int i = 0; i < edgeCount; i++) {
      auto &edge = edges[i];
      if (std::scanf("%d%d", &edge.from, &edge.to) != 2 || edge.from < 0 ||
          edge.from >= nodeCount || edge.to < 0 || edge.to >= nodeCount)
        return false;
      incident[edge.from].push_back(i);
      incident[edge.to].push_back(i);
    }
    xPitch = (width - 30) / columns;
    yPitch = (height - 20) / rows;
    for (int i = 0; i < slotCount; i++)
      centers.push_back({i % columns, i / columns});
    return true;
  }
  void solve() {
    constexpr int swapLimit = 20000;
    std::mt19937 rng(713);
    std::vector<int> allEdges(edgeCount), nodeAtSlot(slotCount);
    std::iota(allEdges.begin(), allEdges.end(), 0);
    std::iota(nodeAtSlot.begin(), nodeAtSlot.end(), 0);
    std::shuffle(nodeAtSlot.begin(), nodeAtSlot.end(), rng);
    slotOfNode.resize(slotCount);
    for (int i = 0; i < slotCount; i++)
      slotOfNode[nodeAtSlot[i]] = i;
    double best = std::numeric_limits<double>::infinity();
    std::vector<int> winner = slotOfNode;
    for (int step = 0; step < swapLimit; step++) {
      const int a = rng() % slotCount, b = rng() % slotCount;
      if (a == b)
        continue;
      int first = nodeAtSlot[a], second = nodeAtSlot[b];
      std::vector<int> changed;
      if (first < nodeCount)
        changed = incident[first];
      if (second < nodeCount)
        for (int index : incident[second])
          if (std::find(changed.begin(), changed.end(), index) == changed.end())
            changed.push_back(index);
      if (changed.empty())
        continue;
      double before = cost(changed);
      std::swap(slotOfNode[first], slotOfNode[second]);
      double delta = cost(changed) - before,
             temperature = 100 * std::pow(.002, double(step) / swapLimit);
      if (delta < 0 || std::uniform_real_distribution<double>(0, 1)(rng) <
                           std::exp(-delta / temperature))
        std::swap(nodeAtSlot[a], nodeAtSlot[b]);
      else
        std::swap(slotOfNode[first], slotOfNode[second]);
      if (step % 25 == 0) {
        double score = cost(allEdges);
        if (score < best) {
          best = score;
          winner = slotOfNode;
        }
      }
    }
    std::printf("%.3f", best);
    for (int i = 0; i < nodeCount; i++)
      std::printf(" %d", winner[i]);
    std::puts("");
    std::fprintf(stderr, "FLOW_PLACEMENT %d %lld\n", swapLimit, inspected);
  }
};
int place() {
  Placement p{};
  if (!p.read())
    return 2;
  p.solve();
  return 0;
}
} // namespace flowplacement
