#!/usr/bin/env python3
"""
Permission Catalog Validator — Enterprise v5 Final
Validates permission-catalog.yaml against Enterprise v5 schema.
Usage: python3 scripts/validate-permission-catalog.py [--fix-hash]
"""
import sys,hashlib
from pathlib import Path
from io import StringIO
from collections import defaultdict
try:
    from ruamel.yaml import YAML
except:
    print("ERROR: ruamel.yaml required. pip3 install ruamel.yaml"); sys.exit(1)

ROOT=Path(__file__).resolve().parent.parent
Y=ROOT/"docs/architecture/permission-catalog.yaml"

VM={"DICTIONARY","BUSINESS","SYSTEM"}
VL={"PUBLIC","ADMIN","CONFIGURATION","INFRASTRUCTURE","INTERNAL"}
VK={"CRUD","ACTION","LIFECYCLE","WORKSPACE_ACCESS"}
VC={"DASHBOARD","USERS","SECURITY","AUDIT","SETTINGS","INFRASTRUCTURE",
    "ORGANIZATION","CURRICULUM","ASSESSMENT","GAMIFICATION","WORKSPACE","REPORTS"}
VD={"DASHBOARD","USERS","SECURITY","AUDIT","SETTINGS","INFRASTRUCTURE",
    "SYSTEM","ORGANIZATION","IDENTITY","ONBOARDING","CURRICULUM",
    "ASSESSMENT","GAMIFICATION","WORKSPACE","REPORTING"}
VO={"dashboard","authorization","audit","settings","infrastructure",
    "organization","curriculum","assessment","gamification","reporting"}
VR={"LOW","MEDIUM","HIGH","CRITICAL"}
VLS={"ACTIVE","DEPRECATED","REMOVED","INTERNAL"}
VV={"PUBLIC","INTERNAL","HIDDEN"}
VA={"NONE","OPTIONAL","REQUIRED"}
VOW={"SELF","ANY"}
VSCOPE={"SELF","CLASS","SCHOOL","GLOBAL"}
VSCHEMA={1,2,3}

# Canonical field order for permissions
CANONICAL=[
    "action","id","kind","displayName","shortDescription","longDescription",
    "technicalDescription","risk","lifecycle","sinceVersion",
    "visibility","audit","ownership","scope","tags","requires","implies",
    "breaking","migrationRequired","aliases",
]

errs=[];warns=[]

def e(m,c=None): errs.append(f"ERROR: [{c}] {m}" if c else f"ERROR: {m}")
def w(m,c=None): warns.append(f"WARNING: [{c}] {m}" if c else f"WARNING: {m}")
def rc(n,a): return f"{n}_{a}"

def cyclic(s,f,cm,res,vis=None):
    if vis is None: vis=set()
    if s in vis: return True
    if s not in cm: return False
    vis.add(s)
    rn,a=cm[s];r=res.get(rn,{})
    if isinstance(r,dict):
        for p in r.get("permissions",[]):
            if isinstance(p,dict) and p.get("action")==a:
                for ref in (p.get(f,[]) or []):
                    if cyclic(ref,f,cm,res,vis): return True
    vis.discard(s)
    return False

def val():
    print(f"Validating: {Y}\n")
    y=YAML();y.preserve_quotes=True
    with open(Y,"r",encoding="utf-8") as f: data=y.load(f)
    sv=data.get("schemaVersion")
    if sv is None: e("Missing schemaVersion","TOP")
    elif sv not in VSCHEMA: e(f"Unsupported schemaVersion {sv}","TOP")
    else: print(f"  ✓ schemaVersion: {sv}")
    cv=data.get("catalogVersion")
    if cv: print(f"  ✓ catalogVersion: {cv}")
    else: e("Missing catalogVersion","TOP")
    if "catalogHash" in data: print(f"  ✓ catalogHash present")
    else: w("Missing catalogHash","TOP")
    for s in ("compatibility","generation","constraints"):
        if s in data: print(f"  ✓ {s} present")
        else: w(f"Missing {s}","TOP")

    res=data.get("resources",{})
    if not res: e("No resources","TOP");return
    print(f"\n  Resources: {len(res)}")
    aids=set();arids=set();aals=set();cm={};rm={}

    for rn,r in res.items():
        if not isinstance(r,dict): continue
        for p in r.get("permissions",[]):
            if isinstance(p,dict): cm[rc(rn,p.get("action",""))]=(rn,p.get("action",""))

    for rn,r in res.items():
        if not isinstance(r,dict): e(f"'{rn}' not dict",rn);continue
        ctx=rn
        rid=r.get("resourceId")
        if not rid: e("Missing resourceId",ctx)
        elif rid in arids: e(f"Duplicate resourceId {rid}",ctx)
        else: arids.add(rid)
        ow=r.get("owner")
        if not ow: e("Missing owner",ctx)
        elif ow not in VO: w(f"Unknown owner '{ow}'",ctx)
        rt=r.get("resourceType")
        if not rt: e("Missing resourceType",ctx)
        elif rt not in VM: e(f"Invalid resourceType '{rt}'",ctx)
        rl=r.get("resourceLayer")
        if not rl: e("Missing resourceLayer",ctx)
        elif rl not in VL: e(f"Invalid resourceLayer '{rl}'",ctx)
        # subtype should NOT exist (removed)
        if r.get("subtype"): e("'subtype' field found. Remove it — resourceLayer is authoritative",ctx)
        ui=r.get("ui")
        if not ui: w("Missing ui block",ctx)
        else:
            for k in("icon","order","navigationGroup"):
                if k not in ui: w(f"Missing ui.{k}",ctx)
        dom=r.get("domain")
        if dom and dom not in VD: w(f"Unknown domain '{dom}'",ctx)
        cat=r.get("category")
        if cat and cat not in VC: w(f"Unknown category '{cat}'",ctx)
        for df in("defaultRequires","defaultScope","defaultOwnership","defaultAudit","defaultVisibility"):
            v=r.get(df)
            if v is not None:
                if df=="defaultRequires" and not isinstance(v,list): e("defaultRequires must be list",ctx)
                if df=="defaultScope":
                    if isinstance(v,list):
                        for s in v:
                            if s not in VSCOPE: w(f"Unknown scope '{s}' in defaultScope",ctx)
                    else: e("defaultScope must be list",ctx)
                if df=="defaultOwnership" and v not in VOW: e(f"Invalid defaultOwnership '{v}'",ctx)
                if df=="defaultAudit" and v not in VA: e(f"Invalid defaultAudit '{v}'",ctx)
                if df=="defaultVisibility" and v not in VV: e(f"Invalid defaultVisibility '{v}'",ctx)

        perms=r.get("permissions",[])
        if not perms: w("No permissions",ctx);continue
        for perm in perms:
            if not isinstance(perm,dict): continue
            a=perm.get("action","");pid=perm.get("id");cd=rc(rn,a)
            if pid is not None:
                if pid in aids: e(f"Duplicate id {pid} ({cd})",ctx)
                aids.add(pid)
            else: e(f"Missing id for '{a}'",ctx)
            k=perm.get("kind")
            if not k: e(f"Missing kind for '{cd}'",ctx)
            elif k not in VK: e(f"Invalid kind '{k}' for '{cd}': {sorted(VK)}",ctx)
            risk=perm.get("risk")
            if not risk: e(f"Missing risk for '{cd}'",ctx)
            elif risk not in VR: e(f"Invalid risk '{risk}' for '{cd}'",ctx)
            lc=perm.get("lifecycle")
            if not lc: e(f"Missing lifecycle for '{cd}'",ctx)
            elif isinstance(lc,dict):
                ls=str(lc.get("status","")).upper()
                if ls not in VLS: e(f"Invalid lifecycle.status '{lc.get('status')}' for '{cd}'",ctx)
                if ls=="DEPRECATED":
                    rp=lc.get("replacement")
                    if rp: rm[cd]=rp
                    dsv=lc.get("deprecatedSinceVersion");sv2=perm.get("sinceVersion")
                    if dsv is not None and sv2 is not None and dsv<sv2:
                        e(f"deprecatedSinceVersion ({dsv}) < sinceVersion ({sv2}) for '{cd}'",ctx)
            for leg in("deprecated","replacement","replacementPermissionCode","deprecatedSinceVersion"):
                if leg in perm: e(f"Legacy field '{leg}' in '{cd}'. Use lifecycle only",ctx)
            if perm.get("sinceVersion") is None: e(f"Missing sinceVersion for '{cd}'",ctx)
            vv=perm.get("visibility")
            if vv is not None and vv not in VV: e(f"Invalid visibility '{vv}' for '{cd}'",ctx)
            au=perm.get("audit")
            if au is not None and au not in VA: e(f"Invalid audit '{au}' for '{cd}'",ctx)
            own=perm.get("ownership")
            if own is not None and own not in VOW: e(f"Invalid ownership '{own}' for '{cd}'",ctx)
            sc=perm.get("scope")
            if sc is not None:
                if isinstance(sc,list):
                    for s in sc:
                        if s not in VSCOPE: w(f"Unknown scope '{s}' in '{cd}'",ctx)
                else: e(f"scope must be list for '{cd}'",ctx)
            tags=perm.get("tags")
            if tags is not None and not isinstance(tags,list): e(f"tags must be list for '{cd}'",ctx)
            for bf in("breaking","migrationRequired"):
                if bf in perm and not isinstance(perm[bf],bool): e(f"{bf} must be bool for '{cd}'",ctx)
            rqs=perm.get("requires");ips=perm.get("implies")
            if rqs and ips:
                com=set(rqs)&set(ips)
                if com: e(f"requires and implies share: {com} in '{cd}'",ctx)
            if rqs and isinstance(rqs,list):
                for r in rqs:
                    if r not in cm: e(f"requires ref '{r}' in '{cd}' not found",ctx)
            if ips and isinstance(ips,list):
                for i in ips:
                    if i not in cm: e(f"implies ref '{i}' in '{cd}' not found",ctx)
            als=perm.get("aliases")
            if als and isinstance(als,list):
                for al in als: aals.add(al)
            # Check field order
            order=list(perm.keys())
            present=[f for f in CANONICAL if f in order]
            canonical_subset=[f for f in CANONICAL if f in present]
            if order!=canonical_subset:
                e(f"Field order violation in '{cd}'. Expected after 'sinceVersion': visibility, audit, ownership, scope, tags, requires, implies, breaking, migrationRequired, aliases",ctx)

    print(f"\n  Cross-permission checks...")
    for cd,rp in rm.items():
        if rp not in cm: e(f"Replacement '{rp}' for '{cd}' not found","REPLACEMENT")
        else:
            rrn,ra=cm[rp];rr=res.get(rrn,{})
            if isinstance(rr,dict):
                for rp2 in rr.get("permissions",[]):
                    if isinstance(rp2,dict) and rp2.get("action")==ra:
                        rlc=rp2.get("lifecycle",{})
                        if isinstance(rlc,dict) and str(rlc.get("status","")).upper()=="DEPRECATED":
                            e(f"Replacement '{rp}' for '{cd}' is DEPRECATED","REPLACEMENT")
    for cd in rm:
        vis={cd};cur=cd
        while cur in rm:
            nxt=rm[cur]
            if nxt in vis: e(f"Circular: {' → '.join(list(vis)+[nxt])}","REPLACEMENT");break
            vis.add(nxt);cur=nxt
    for cd in cm:
        if cyclic(cd,"requires",cm,res): e(f"Circular requires for '{cd}'","REQUIRES")
    for cd in cm:
        if cyclic(cd,"implies",cm,res): e(f"Circular implies for '{cd}'","IMPLIES")

    print(f"  VIEW consistency...")
    for rn,r in res.items():
        if not isinstance(r,dict): continue
        for p in r.get("permissions",[]):
            if not isinstance(p,dict): continue
            if p.get("action")=="VIEW" and p.get("requires") is not None:
                e(f"VIEW '{rc(rn,'VIEW')}' has requires","rn")

    print();print("="*60)
    if errs:
        print(f"  ✗ FAILED — {len(errs)} error(s), {len(warns)} warning(s)\n")
        for x in errs: print(f"  {x}")
        if warns: print();[print(f"  {x}") for x in warns]
        return False
    elif warns:
        print(f"  ✓ VALID — {len(warns)} warning(s)\n")
        for x in warns: print(f"  {x}")
        return True
    else:
        print(f"  ✓ VALID — no errors, no warnings")
        return True

def fix_hash():
    y=YAML();y.preserve_quotes=True;y.indent(mapping=2,sequence=4,offset=2);y.width=4096
    with open(Y,"r",encoding="utf-8") as f: d=y.load(f)
    d.pop("catalogHash",None);b=StringIO();y.dump(d,b)
    h=hashlib.sha256(b.getvalue().encode("utf-8")).hexdigest()
    with open(Y,"w",encoding="utf-8") as f: d["catalogHash"]=h;y.dump(d,f)
    print(f"Updated catalogHash: {h}")

if __name__=="__main__":
    if "--fix-hash" in sys.argv: fix_hash()
    else: sys.exit(0 if val() else 1)
