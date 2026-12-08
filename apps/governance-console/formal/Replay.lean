import Lean

namespace Replay

/-- The exported trace contains one settlement timestamp per order in this order:
    clearing margin, securities settlement, customer batch. -/
structure Frame where
  time : String
  cash : Int
  headroom : Int
  peakDraw : Nat
  settled : List (Option Nat)
  released : List String
  missed : Nat
  deriving Lean.FromJson

structure Plan where
  delayed : Bool
  holdBatch : Bool
  line : Nat
  frames : List Frame
  deriving Lean.FromJson

def times := ["09:00", "09:10", "09:20", "09:30", "09:45", "10:00", "10:05", "10:15"]
def amounts : List Int := [40, 25, 30]
def due : List Nat := [3, 4, 5]
def orderIds := ["margin", "securities", "batch"]

def releases (plan : Plan) := [3, 4, if plan.holdBatch then 5 else 1]

def receipts (plan : Plan) (tick : Nat) : Int :=
  (if tick ≥ (if plan.delayed then 6 else 2) then 35 else 0) +
  (if tick ≥ 7 then 30 else 0)

def paid (settled : List (Option Nat)) : Int :=
  ((settled.zip amounts).filterMap fun (atTick, amount) => atTick.map fun _ => amount).sum

def cutoffMisses (tick : Nat) (frame : Frame) : Nat :=
  ((frame.settled.zip due).filter fun (settled, cutoff) =>
    tick ≥ cutoff && (settled.map (fun t => decide (t > cutoff)) |>.getD true)).length

def cashReconciles (p : Plan) (tick : Nat) (f : Frame) : Bool :=
  f.cash == 50 + receipts p tick - paid f.settled && f.headroom == f.cash + p.line &&
    f.headroom ≥ 0

theorem cash_within_credit {p : Plan} {tick : Nat} {f : Frame}
    (checked : cashReconciles p tick f = true) :
    f.cash = 50 + receipts p tick - paid f.settled ∧ -(p.line : Int) ≤ f.cash := by
  simp [cashReconciles, Bool.and_eq_true] at checked
  obtain ⟨⟨balance, headroom⟩, bound⟩ := checked
  exact ⟨balance, by omega⟩

/-- Run the published priority order once at this tick. Available funds include the
    credit line and all receipts through the tick, net of earlier postings. -/
def postAvailable (tick : Nat) (available : Int) : List (Option Nat × Nat × Int) → List (Option Nat)
  | [] => []
  | (some t, _, _) :: rest => some t :: postAvailable tick available rest
  | (none, release, amount) :: rest =>
    if release ≤ tick && amount ≤ available then
      some tick :: postAvailable tick (available - amount) rest
    else none :: postAvailable tick available rest

def frameAgrees (p : Plan) (tick : Nat) (f : Frame) : Bool := Id.run do
  let rs := releases p
  let expectedReleased := (orderIds.zip rs).filterMap fun (id, start) =>
    if start ≤ tick then some id else none
  let previous := (p.frames.take tick).getLast?
  let previousPaid := (previous.map (·.settled)).getD [none, none, none]
  let available := 50 + receipts p tick - paid previousPaid + p.line
  let expectedPosts := postAvailable tick available (previousPaid.zip (rs.zip amounts))
  return f.settled.length == 3 && times[tick]? == some f.time &&
    expectedReleased.length == f.released.length && expectedReleased.all f.released.contains &&
    f.settled == expectedPosts && cashReconciles p tick f && f.missed == cutoffMisses tick f &&
    f.peakDraw == max ((previous.map (·.peakDraw)).getD 0) (-f.cash).toNat

def planAgrees (p : Plan) : Bool :=
  p.frames.length == times.length && p.frames.zipIdx.all (fun (f, tick) => frameAgrees p tick f) &&
  (p.frames.getLast?.any fun f => f.settled.all Option.isSome && f.cash == 20)

def allPlans (plans : List Plan) : Bool :=
  plans.length == 12 && [false, true].all fun delayed => [false, true].all fun holdBatch =>
    [0, 20, 40].all fun line =>
      plans.any fun p => p.delayed == delayed && p.holdBatch == holdBatch && p.line == line && planAgrees p

end Replay

def main : IO UInt32 := do
  let data ← (← IO.getStdin).getLine
  match Lean.Json.parse data >>= Lean.fromJson? (α := List Replay.Plan) with
  | .error e => IO.eprintln e; return 1
  | .ok plans =>
    if Replay.allPlans plans then
      IO.println "Lean reconciled all 96 frames across 12 payment plans."
      return 0
    for p in plans do
      for (f, tick) in p.frames.zipIdx do
        unless Replay.frameAgrees p tick f do
          IO.eprintln s!"Invalid frame at {f.time}, delayed={p.delayed}, holdBatch={p.holdBatch}, line={p.line}"
    IO.eprintln "Payment replay coverage or reconciliation failed."
    return 1
