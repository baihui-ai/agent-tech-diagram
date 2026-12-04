// Bookkeeping for the ER budget. The C4 kernel uses its original compiled
// policy.
static long long erCalls = 0, erPrepared = 0, erCallLimit = 0, erPrepLimit = 0;
static int erRounds = 600;
static std::map<std::pair<double, double>, std::vector<unsigned char>>
    erDockCells;
static void erReport() {
  std::cerr << "ER_WORK " << expanded << ' ' << erCalls << ' ' << erPrepared
            << '\n';
}
static void erPrep(long long cells) {
  if (cells < 0 || erPrepared + cells > erPrepLimit)
    std::exit(4);
  erPrepared += cells;
}
static void erCall() {
  if (erCalls >= erCallLimit)
    std::exit(4);
  ++erCalls;
}
