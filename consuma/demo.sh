#!/bin/bash

# =============================================================================
# API Scheduler Demo Script
# Run this script while recording your Loom video
# Press ENTER to advance to each step
# =============================================================================

# Colors for better visibility
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Base URL
BASE_URL="http://localhost:3000"

# Function to print section headers
section() {
    echo ""
    echo -e "${YELLOW}═══════════════════════════════════════════════════════════════${NC}"
    echo -e "${YELLOW}  $1${NC}"
    echo -e "${YELLOW}═══════════════════════════════════════════════════════════════${NC}"
    echo ""
}

# Function to print step info
step() {
    echo -e "${CYAN}▶ $1${NC}"
    echo ""
}

# Function to wait for user
pause() {
    echo -e "${GREEN}[Press ENTER to continue...]${NC}"
    read -r
    echo ""
}

# Function to run and display a curl command
run_curl() {
    echo -e "${BLUE}$ $1${NC}"
    echo ""
    eval "$1"
    echo ""
}

# =============================================================================
# DEMO START
# =============================================================================

clear
section "API SCHEDULER DEMO"
echo "This script will walk through the demo step by step."
echo "Press ENTER after each step when you're ready to continue."
echo ""
pause

# -----------------------------------------------------------------------------
# Step 1: Health Check
# -----------------------------------------------------------------------------
section "STEP 1: Health Check"
step "First, let's verify the server is running..."

run_curl "curl -s $BASE_URL/health | jq ."

pause

# -----------------------------------------------------------------------------
# Step 2: Create a Target
# -----------------------------------------------------------------------------
section "STEP 2: Create a Target"
step "Creating a target - this defines WHAT HTTP request to make"
step "We're using jsonplaceholder.typicode.com as our test API"

TARGET_RESPONSE=$(curl -s -X POST "$BASE_URL/targets" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://jsonplaceholder.typicode.com/posts/1",
    "method": "GET",
    "timeout_ms": 5000
  }')

echo -e "${BLUE}$ curl -X POST $BASE_URL/targets ...${NC}"
echo ""
echo "$TARGET_RESPONSE" | jq .

# Extract target ID
TARGET_ID=$(echo "$TARGET_RESPONSE" | jq -r '.id')
echo ""
echo -e "${GREEN}✓ Target ID: $TARGET_ID${NC}"

pause

# -----------------------------------------------------------------------------
# Step 3: Create a Window Schedule
# -----------------------------------------------------------------------------
section "STEP 3: Create a Window Schedule"
step "Creating a schedule that runs every 5 seconds for 25 seconds"
step "This will trigger approximately 5 runs, then auto-complete"

SCHEDULE_RESPONSE=$(curl -s -X POST "$BASE_URL/schedules" \
  -H "Content-Type: application/json" \
  -d "{
    \"target_id\": \"$TARGET_ID\",
    \"type\": \"window\",
    \"interval_seconds\": 5,
    \"duration_seconds\": 25
  }")

echo -e "${BLUE}$ curl -X POST $BASE_URL/schedules ...${NC}"
echo ""
echo "$SCHEDULE_RESPONSE" | jq .

# Extract schedule ID
SCHEDULE_ID=$(echo "$SCHEDULE_RESPONSE" | jq -r '.id')
echo ""
echo -e "${GREEN}✓ Schedule ID: $SCHEDULE_ID${NC}"
echo -e "${GREEN}✓ Status: $(echo "$SCHEDULE_RESPONSE" | jq -r '.status')${NC}"
echo -e "${GREEN}✓ Ends at: $(echo "$SCHEDULE_RESPONSE" | jq -r '.ends_at')${NC}"

pause

# -----------------------------------------------------------------------------
# Step 4: Watch Runs Being Created
# -----------------------------------------------------------------------------
section "STEP 4: Watch Runs (Live)"
step "Let's wait a few seconds and watch runs being created..."
step "The scheduler is now making HTTP requests in the background"

echo -e "${YELLOW}Waiting 8 seconds for runs to execute...${NC}"
echo ""

for i in {1..8}; do
    echo -n "."
    sleep 1
done
echo ""
echo ""

run_curl "curl -s '$BASE_URL/runs?schedule_id=$SCHEDULE_ID' | jq '.runs[] | {id: .id, status: .status, scheduled_at: .scheduled_at}'"

echo -e "${GREEN}✓ Runs are being created and executed!${NC}"

pause

# -----------------------------------------------------------------------------
# Step 5: Inspect a Run with Attempt Details
# -----------------------------------------------------------------------------
section "STEP 5: Inspect Run Details"
step "Let's look at one run in detail - including the HTTP attempt"

# Get the first run ID
RUN_ID=$(curl -s "$BASE_URL/runs?schedule_id=$SCHEDULE_ID" | jq -r '.runs[0].id')

echo -e "${BLUE}$ curl -s $BASE_URL/runs/$RUN_ID | jq .${NC}"
echo ""
curl -s "$BASE_URL/runs/$RUN_ID" | jq .

echo ""
echo -e "${GREEN}✓ We captured: status code, latency, response size, and full response${NC}"

pause

# -----------------------------------------------------------------------------
# Step 6: Check Metrics
# -----------------------------------------------------------------------------
section "STEP 6: Metrics"
step "The /metrics endpoint shows aggregated statistics"

run_curl "curl -s $BASE_URL/metrics | jq ."

echo -e "${GREEN}✓ Success rate, average latency, error breakdown - all tracked${NC}"

pause

# -----------------------------------------------------------------------------
# Step 7: Wait for Schedule to Complete
# -----------------------------------------------------------------------------
section "STEP 7: Window Auto-Completion"
step "Let's wait for the window to expire and verify it auto-completes..."

# Calculate remaining time
ENDS_AT=$(curl -s "$BASE_URL/schedules/$SCHEDULE_ID" | jq -r '.ends_at')
echo "Schedule ends at: $ENDS_AT"
echo ""
echo -e "${YELLOW}Waiting for window to expire...${NC}"

# Wait until schedule completes (check every 2 seconds)
for i in {1..15}; do
    STATUS=$(curl -s "$BASE_URL/schedules/$SCHEDULE_ID" | jq -r '.status')
    if [ "$STATUS" = "completed" ]; then
        break
    fi
    echo -n "."
    sleep 2
done
echo ""
echo ""

run_curl "curl -s '$BASE_URL/schedules/$SCHEDULE_ID' | jq '{id: .id, status: .status, type: .type}'"

echo -e "${GREEN}✓ Schedule automatically marked as 'completed' when window expired!${NC}"

pause

# -----------------------------------------------------------------------------
# Step 8: Final Run Count
# -----------------------------------------------------------------------------
section "STEP 8: Final Summary"
step "Let's see all the runs that were created"

run_curl "curl -s '$BASE_URL/runs?schedule_id=$SCHEDULE_ID' | jq '.runs | length' | xargs -I {} echo 'Total runs: {}'"

echo ""
run_curl "curl -s '$BASE_URL/runs?schedule_id=$SCHEDULE_ID' | jq '.runs[] | {status: .status, latency: (.completed_at | if . then \"completed\" else \"pending\" end)}'"

pause

# -----------------------------------------------------------------------------
# Bonus: Pause/Resume Demo (Optional)
# -----------------------------------------------------------------------------
section "BONUS: Pause/Resume (Optional)"
step "Want to demo pause/resume? This creates another schedule..."
echo -e "${YELLOW}Press ENTER to skip, or type 'yes' to continue:${NC}"
read -r CONTINUE

if [ "$CONTINUE" = "yes" ]; then
    step "Creating an interval schedule..."
    
    INTERVAL_RESPONSE=$(curl -s -X POST "$BASE_URL/schedules" \
      -H "Content-Type: application/json" \
      -d "{
        \"target_id\": \"$TARGET_ID\",
        \"type\": \"interval\",
        \"interval_seconds\": 3
      }")
    
    INTERVAL_ID=$(echo "$INTERVAL_RESPONSE" | jq -r '.id')
    echo "Created interval schedule: $INTERVAL_ID"
    echo ""
    
    sleep 5
    echo "After 5 seconds, let's pause it..."
    run_curl "curl -s -X POST '$BASE_URL/schedules/$INTERVAL_ID/pause' | jq '{status: .status}'"
    
    sleep 3
    echo "Now resuming..."
    run_curl "curl -s -X POST '$BASE_URL/schedules/$INTERVAL_ID/resume' | jq '{status: .status}'"
    
    sleep 3
    echo "Pausing again to clean up..."
    curl -s -X POST "$BASE_URL/schedules/$INTERVAL_ID/pause" > /dev/null
fi

# -----------------------------------------------------------------------------
# End
# -----------------------------------------------------------------------------
section "DEMO COMPLETE"
echo -e "${GREEN}✓ Created a target (HTTP endpoint configuration)${NC}"
echo -e "${GREEN}✓ Created a window schedule (runs for limited duration)${NC}"
echo -e "${GREEN}✓ Watched runs execute in real-time${NC}"
echo -e "${GREEN}✓ Inspected run details with attempt history${NC}"
echo -e "${GREEN}✓ Checked aggregated metrics${NC}"
echo -e "${GREEN}✓ Verified auto-completion of window schedule${NC}"
echo ""
echo -e "${YELLOW}Key IDs from this demo:${NC}"
echo "  Target ID:   $TARGET_ID"
echo "  Schedule ID: $SCHEDULE_ID"
echo ""
echo "Thanks for watching!"
echo ""
