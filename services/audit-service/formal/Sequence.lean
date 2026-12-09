import Lean

namespace AuditSequence

/-- Bounds are inclusive. Zero means omitted. A scoped range loads one predecessor. -/
def firstLoaded (lo : Nat) := max 1 (lo - 1)

def accept (lo hi : Nat) (rows : List Nat) : Bool :=
  match rows with
  | [] => lo == 0 && hi == 0
  | _ :: _ =>
    rows == List.range' (firstLoaded lo) rows.length &&
    (lo ≤ 1 || rows.length ≥ 2) &&
    (hi == 0 || rows.getLast? == some hi)

theorem exact_sequence {lo hi n ns} (h : accept lo hi (n :: ns) = true) :
    n :: ns = List.range' (firstLoaded lo) (n :: ns).length := by
  simpa [accept] using ((Bool.and_eq_true_iff.mp (Bool.and_eq_true_iff.mp h).1).1)

theorem requested_end_reached {lo hi n ns} (bound : hi ≠ 0)
    (h : accept lo hi (n :: ns) = true) : (n :: ns).getLast? = some hi := by
  simpa [bound] using (Bool.and_eq_true_iff.mp h).2

theorem empty_iff (lo hi : Nat) : accept lo hi [] = true ↔ lo = 0 ∧ hi = 0 := by
  simp [accept]

def cases : List Lean.Json := Id.run do
  let seqs := [[], [0], [1], [2], [1,1], [1,2], [1,3], [0,1], [2,3],
    [3,2], [1,2,3], [2,3,4], [1,2,2], [1,3,4], [2,4,5], [1,2,3,4]]
  return [0,1,2,3,4].flatMap fun lo => [0,1,2,3,4].flatMap fun hi => seqs.map fun rows =>
    Lean.Json.mkObj [("from", Lean.toJson lo), ("to", Lean.toJson hi),
      ("seqs", Lean.toJson rows), ("valid", Lean.toJson (accept lo hi rows))]
end AuditSequence

def main : IO Unit := IO.println (Lean.toJson AuditSequence.cases).compress
