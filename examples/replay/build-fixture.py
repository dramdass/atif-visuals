"""Generate deterministic synthetic ATIF capture and external verification evidence.
Run with the public pinned atif-evals v0.1.10 environment. No model or network.
"""
import argparse,json
from pathlib import Path
from atif_evals.convert import iter_trajectories
from atif_evals.interaction import iter_windows
from harbor.models.trajectories import Trajectory
ROOT=Path(__file__).parent

def candidate(value):
    return value.lower()

def result(case,value,expected):
    actual=candidate(value)
    return {"case":case,"input":value,"expected":expected,"actual":actual,"passed":actual==expected}

def normalize():
    [trajectory]=iter_trajectories(ROOT/"source-chat.jsonl","openai-chat")
    full=trajectory.model_dump(mode="json",exclude_none=True)
    history={"schema_version":"ATIF-v1.8","trajectory_id":"synthetic-slug-history",
             "agent":{"name":"synthetic-history-projection","version":"1"},
             "extra":{"capture_kind":"human-input-history","partial_capture":True},
             "steps":[{"step_id":i,"source":"user","message":s["message"]}
                      for i,s in enumerate([s for s in full["steps"] if s["source"]=="user"],1)]}
    history=Trajectory.model_validate(history).model_dump(mode="json",exclude_none=True)
    return full,history

def events(t):
    out=[]
    for step in t["steps"]:
        sid=step["step_id"]
        out.append({"kind":"human" if step["source"]=="user" else "agent","step":sid,"text":step["message"]})
        for call in step.get("tool_calls",[]):
            out.append({"kind":"tool-call","step":sid,"text":call["function_name"]+"("+json.dumps(call["arguments"],sort_keys=True)+")"})
        for observation in (step.get("observation") or {}).get("results",[]):
            out.append({"kind":"tool-result","step":sid,"text":observation["content"]})
    return out

def build():
    full,history=normalize()
    def run(t,capture):
        windows=list(iter_windows(t))
        return {"capture":capture,"events":events(t),
                "windows":[{"step":t["steps"][w.step_index]["step_id"],"action":w.action} for w in windows]}
    visible=result("Visible fixture","HELLO","hello")
    independent=result("Independent whitespace case"," HELLO ","hello")
    assert visible["passed"] and not independent["passed"]
    replay={"schema":"atif-visuals/synthetic-replay-v1","synthetic":True,
            "task":"Lowercase a string and remove surrounding spaces.",
            "candidate":"return value.lower()",
            "full":run(full,"full"),"history":run(history,"history_only"),
            "visible":visible,"independent":independent}
    return {"full.json":full,"history.json":history,"fixture.json":replay}

def main():
    arg=argparse.ArgumentParser(description=__doc__);arg.add_argument("--check",action="store_true")
    check=arg.parse_args().check
    for name,obj in build().items():
        text=json.dumps(obj,indent=2,ensure_ascii=False)+"\n"
        path=ROOT/name
        if check:
            if path.read_text()!=text:raise SystemExit("Fixture drift: "+name)
        else:path.write_text(text)
    print("Synthetic normalized captures and independent checks verified")
if __name__=="__main__":main()
