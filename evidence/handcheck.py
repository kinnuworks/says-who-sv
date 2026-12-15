import json, random, urllib.request, urllib.error, sys, re
rows=[json.loads(l) for l in open(sys.argv[1] if len(sys.argv)>1 else "evidence/ai-references-v2-heldout.jsonl")]
items=[]
for r in rows:
    for c in r["result"]["citations"]:
        items.append((r["model"].split("/")[1], r["topic"], c))
wrong=[i for i in items if i[2]["check"]["verdict"]=="wrong"]
rest=[i for i in items if i[2]["check"]["verdict"]!="wrong"]
random.seed(20261215); others=random.sample(rest, min(10,len(rest)))
def csl(doi):
    req=urllib.request.Request("https://doi.org/"+urllib.parse.quote(doi,safe="/()<>:;"),headers={"Accept":"application/vnd.citationstyles.csl+json","User-Agent":"SaysWho-handcheck/1.0"})
    try:
        with urllib.request.urlopen(req,timeout=25) as f: return 200, json.load(f)
    except urllib.error.HTTPError as e: return e.code, None
    except Exception as e: return 0, None
import urllib.parse
out=[]
for model,topic,c in wrong+others:
    m=re.search(r"doi\.org/(.+)$", c["link"]); doi=m.group(1) if m else None
    st,d=csl(doi) if doi else (None,None)
    rec=None
    if d:
        y=(d.get("issued",{}).get("date-parts") or [[None]])[0][0]
        rec={"title":(d.get("title") or "")[:90],"first":(d.get("author") or [{}])[0].get("family"),"year":y}
    out.append({"model":model,"topic":topic,"verdict":c["check"]["verdict"],"reason":(c["check"]["reasons"] or [""])[0][:110],"sentence":c["sentence"][:150],"link":c["link"],"doi_status":st,"record":rec,"in_sample":"wrong" if c["check"]["verdict"]=="wrong" else "random10"})
json.dump(out,open(sys.argv[2] if len(sys.argv)>2 else "evidence/ai-references-handcheck.json","w"),indent=1)
print(len(out),"items")
