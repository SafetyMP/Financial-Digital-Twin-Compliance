-- status: taxonomy | the synthetic 100% monitoring line on admissible records
namespace LiquidityCorrection

-- Inputs are non-negative integer millions. `qualified` stands for the result of
-- application checks (scope, arrival time and revision chain), not source authenticity.
def result (qualified : Bool) (assets outflows : Nat) : String :=
  if !qualified || outflows == 0 then "needs-evidence"
  else if assets < outflows then "below-line" else "at-or-above"

theorem unqualified_has_no_finding (assets outflows : Nat) :
    result false assets outflows = "needs-evidence" := by simp [result]

theorem equality_is_not_below (amount : Nat) (positive : amount > 0) :
    result true amount amount = "at-or-above" := by
  have nonzero : amount ≠ 0 := Nat.ne_of_gt positive
  simp [result, nonzero]

example : result true 92 100 = "below-line" := by decide
example : result true 92 92 = "at-or-above" := by decide
example : result true 92 0 = "needs-evidence" := by decide

def render : String := String.intercalate "\n" [
  "// Generated from formal/LiquidityCorrection.lean; exact 100% monitoring line.",
  "export function classifyLiquidity(qualified: boolean, assets: number, outflows: number) {",
  "  if (!qualified || outflows === 0) return " ++ reprStr (result false 0 1) ++ ";",
  "  return assets < outflows ? " ++ reprStr (result true 0 1) ++ " : " ++ reprStr (result true 1 1) ++ ";",
  "}", ""]

end LiquidityCorrection

def main (args : List String) : IO Unit := do
  let path := "src/lib/liquidity-correction.generated.ts"
  match args with
  | ["--write"] => IO.FS.writeFile path LiquidityCorrection.render
  | [] => unless (← IO.FS.readFile path) == LiquidityCorrection.render do
            throw (IO.userError s!"Regenerate {path} using --write.")
  | _ => throw (IO.userError "Expected --write or no arguments.")
