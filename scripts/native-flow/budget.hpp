// The flow policy allocates a budget to each source relationship. Spatial
// preparation common to a board counts once globally and against each member's
// remaining grid allowance. Never start a fresh allowance on the fine grid.
#include <sstream>
struct FlowUsage {
  long long expanded, calls, prepared;
};
static std::vector<FlowUsage> flowUsed, flowLimits;
static int flowOwner = -1;
static long long flowShared = 0;
static void flowReport() {
  std::cerr << "FLOW_SHARED " << flowShared << '\n';
  for (size_t i = 0; i < flowUsed.size(); i++) {
    auto u = flowUsed[i];
    std::cerr << "FLOW_EDGE " << i << " " << u.expanded << " " << u.calls << " "
              << u.prepared << '\n';
  }
}
static bool flowInit(const char *arg, int count) {
  std::istringstream in(arg);
  char sep;
  FlowUsage limits;
  for (int i = 0; i < count; i++) {
    if (i && (!(in >> sep) || sep != '/'))
      return false;
    if (!(in >> limits.expanded >> sep) || sep != ',' ||
        !(in >> limits.calls >> sep) || sep != ',' || !(in >> limits.prepared))
      return false;
    if (limits.expanded < 0 || limits.expanded > 300000 || limits.calls < 0 ||
        limits.calls > 160 || limits.prepared < 0 || limits.prepared > 16000000)
      return false;
    flowLimits.push_back(limits);
  }
  if (in >> sep)
    return false;
  flowUsed.resize(count);
  std::atexit(flowReport);
  return true;
}
static void flowPrepare(long long cells) {
  if (flowOwner < 0) {
    for (size_t i = 0; i < flowUsed.size(); i++)
      if (flowUsed[i].prepared + flowShared + cells > flowLimits[i].prepared)
        std::exit(4);
    flowShared += cells;
  } else {
    if (flowUsed[flowOwner].prepared + flowShared + cells >
        flowLimits[flowOwner].prepared)
      std::exit(4);
    flowUsed[flowOwner].prepared += cells;
  }
  erPrep(cells);
}
static void flowCall() {
  if (flowOwner < 0 || flowUsed[flowOwner].calls >= flowLimits[flowOwner].calls)
    std::exit(4);
  flowUsed[flowOwner].calls++;
  erCall();
}
static bool flowExpand() {
  if (flowOwner < 0 ||
      flowUsed[flowOwner].expanded >= flowLimits[flowOwner].expanded)
    return false;
  flowUsed[flowOwner].expanded++;
  return true;
}
