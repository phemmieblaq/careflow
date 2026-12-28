# Sourced by ops/kube. Only touch this lab's replicated app workloads.
check
for app in backend frontend; do
  ready "deployment/$app"
  [[ $(k get deployment "$app" -o jsonpath='{.status.availableReplicas}') == 2 ]] ||
    fail "Restore two available $app replicas before the drill."
done

before=$(k get pods -l app=backend -o name)
victim=$(head -n 1 <<< "$before")
[[ $victim == pod/backend-* ]] || fail "Unexpected pod name"
k delete "$victim" --timeout=90s
ready deployment/backend
k wait --for=condition=Ready pods -l app=backend --timeout=120s
after=$(k get pods -l app=backend -o name)
[[ $(wc -l <<< "$after") -eq 2 && $after != *"$victim"* ]] || fail "Pod replacement not confirmed"
echo "Replacement verified. Current API pods:"
echo "$after"
check

# Sample the public login endpoint throughout a same-image rolling restart.
k rollout restart deployment/frontend
ready deployment/frontend &
rollout=$!
samples=0
failures=0
while kill -0 "$rollout" 2>/dev/null; do
  samples=$((samples + 1))
  if ! curl -fsS --max-time 5 http://127.0.0.1:3400/login -o /dev/null; then
    failures=$((failures + 1))
  fi
  sleep 1
done
wait "$rollout"
echo "Login samples: $samples, failed: $failures"
[[ $samples -gt 0 && $failures -eq 0 ]] || fail "Review frontend rollout"
check
