#define LILY_ER_PORTS
#define LILY_FLOW_PORTS
#define main routePorts
#include "../native-dense/paths.cpp"
#undef main
#include "placement.hpp"
int main(int argc, char **argv) {
  if (argc < 2)
    return 2;
  const std::string mode = argv[1];
  if (mode == "place")
    return flowplacement::place();
  if (mode == "route")
    return routePorts(argc - 1, argv + 1);
  return 2;
}
