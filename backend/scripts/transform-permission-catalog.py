#!/usr/bin/env python3
"""
Enterprise Permission Catalog Transformer v5 — Final Architecture
"""
import sys
from pathlib import Path

try:
    from ruamel.yaml import YAML
    from ruamel.yaml.comments import CommentedMap, CommentedSeq
except ImportError:
    print("ERROR: ruamel.yaml required. pip3 install ruamel.yaml")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
INPUT = ROOT / "docs/architecture/permission-catalog.yaml"
OUTPUT = ROOT / "docs/architecture/permission-catalog.yaml"

RESOURCE_IDS = [
    "DASHBOARD","USER","ROLE","PERMISSION","AUDIT","SETTINGS",
    "SYSTEM_HEALTH","SYSTEM_ADMIN","ACCESS_RECOVERY","ORGANIZATION",
    "MEMBERSHIP","INVITATION","TEACHER_PROFILE","STUDENT_PROFILE",
    "PARENT_PROFILE","ONBOARDING","SUBJECT","SUBJECT_TYPE","TAG",
    "GRADE_SCALE","GRADE_VALUE","GRADE_RULE","GRADE_LEVEL",
    "CLASS_TEMPLATE","CLASS_LETTER","SCHOOL","SCHOOL_CLASS","COURSE",
    "GRADE","STUDENT_GRADE","TOPIC","CHAPTER","LESSON","ACTIVITY",
    "QUIZ","QUESTION","PROGRAM","CURRICULUM","GRADE_SUBJECT",
    "PROGRAM_CURRICULUM","CURRICULUM_GRADE_SUBJECT","TOPIC_PROPOSAL",
    "DELEGATION_RULE","SYSTEM_WORKSPACE","ADMIN_WORKSPACE",
    "CONTENT_WORKSPACE","TEACHER_WORKSPACE","STUDENT_WORKSPACE",
    "PARENT_WORKSPACE","ACHIEVEMENT","REWARD","TITLE",
    "GAMIFICATION_RULE","REPORT","LEARNING_AREA",
]
RID_MAP = {n: f"R-{i+1:04d}" for i, n in enumerate(RESOURCE_IDS)}

OWNER_MAP = {
    "DASHBOARD":"dashboard","USER":"authorization","ROLE":"authorization",
    "PERMISSION":"authorization","AUDIT":"audit","SETTINGS":"settings",
    "SYSTEM_HEALTH":"infrastructure","SYSTEM_ADMIN":"authorization",
    "ACCESS_RECOVERY":"authorization","ORGANIZATION":"organization",
    "MEMBERSHIP":"organization","INVITATION":"organization",
    "TEACHER_PROFILE":"organization","STUDENT_PROFILE":"organization",
    "PARENT_PROFILE":"organization","ONBOARDING":"organization",
    "SUBJECT":"curriculum","SUBJECT_TYPE":"curriculum","TAG":"curriculum",
    "GRADE_SCALE":"curriculum","GRADE_VALUE":"curriculum","GRADE_RULE":"curriculum",
    "GRADE_LEVEL":"curriculum","CLASS_TEMPLATE":"curriculum","CLASS_LETTER":"curriculum",
    "SCHOOL":"organization","SCHOOL_CLASS":"curriculum","COURSE":"curriculum",
    "GRADE":"assessment","STUDENT_GRADE":"assessment","TOPIC":"curriculum",
    "CHAPTER":"curriculum","LESSON":"curriculum","ACTIVITY":"curriculum",
    "QUIZ":"assessment","QUESTION":"assessment","PROGRAM":"curriculum",
    "CURRICULUM":"curriculum","GRADE_SUBJECT":"curriculum",
    "PROGRAM_CURRICULUM":"curriculum","CURRICULUM_GRADE_SUBJECT":"curriculum",
    "TOPIC_PROPOSAL":"curriculum","DELEGATION_RULE":"authorization",
    "SYSTEM_WORKSPACE":"authorization","ADMIN_WORKSPACE":"authorization",
    "CONTENT_WORKSPACE":"authorization","TEACHER_WORKSPACE":"authorization",
    "STUDENT_WORKSPACE":"authorization","PARENT_WORKSPACE":"authorization",
    "ACHIEVEMENT":"gamification","REWARD":"gamification","TITLE":"gamification",
    "GAMIFICATION_RULE":"gamification","REPORT":"reporting",
    "LEARNING_AREA":"curriculum",
}

UI_MAP = {
    "DASHBOARD":("dashboard",10,"DASHBOARD"),"USER":("users",20,"SECURITY"),
    "ROLE":("shield",25,"SECURITY"),"PERMISSION":("lock",26,"SECURITY"),
    "AUDIT":("activity",30,"SECURITY"),"SETTINGS":("settings",40,"SETTINGS"),
    "SYSTEM_HEALTH":("activity",50,"INFRASTRUCTURE"),
    "SYSTEM_ADMIN":("shield",21,"SECURITY"),
    "ACCESS_RECOVERY":("unlock",27,"SECURITY"),
    "ORGANIZATION":("building",60,"ORGANIZATION"),
    "MEMBERSHIP":("users",61,"ORGANIZATION"),
    "INVITATION":("mail",62,"ORGANIZATION"),
    "TEACHER_PROFILE":("users",63,"ORGANIZATION"),
    "STUDENT_PROFILE":("users",64,"ORGANIZATION"),
    "PARENT_PROFILE":("users",65,"ORGANIZATION"),
    "ONBOARDING":("compass",66,"SETTINGS"),
    "SUBJECT":("book-open",70,"CURRICULUM"),
    "SUBJECT_TYPE":("tag",71,"CURRICULUM"),"TAG":("tag",72,"CURRICULUM"),
    "GRADE_SCALE":("bar-chart",73,"CURRICULUM"),
    "GRADE_VALUE":("list",74,"CURRICULUM"),
    "GRADE_RULE":("settings",75,"CURRICULUM"),
    "GRADE_LEVEL":("layers",76,"CURRICULUM"),
    "CLASS_TEMPLATE":("file-text",77,"CURRICULUM"),
    "CLASS_LETTER":("type",78,"CURRICULUM"),
    "SCHOOL":("building",67,"ORGANIZATION"),
    "SCHOOL_CLASS":("grid",79,"CURRICULUM"),
    "COURSE":("book-open",80,"CURRICULUM"),
    "GRADE":("award",90,"ASSESSMENT"),
    "STUDENT_GRADE":("award",91,"ASSESSMENT"),
    "TOPIC":("file",100,"CURRICULUM"),"CHAPTER":("book",101,"CURRICULUM"),
    "LESSON":("file-text",102,"CURRICULUM"),
    "ACTIVITY":("edit",103,"CURRICULUM"),
    "QUIZ":("help-circle",110,"ASSESSMENT"),
    "QUESTION":("help-circle",111,"ASSESSMENT"),
    "PROGRAM":("book",120,"CURRICULUM"),
    "CURRICULUM":("book",121,"CURRICULUM"),
    "GRADE_SUBJECT":("book",122,"CURRICULUM"),
    "PROGRAM_CURRICULUM":("book",123,"CURRICULUM"),
    "CURRICULUM_GRADE_SUBJECT":("book",124,"CURRICULUM"),
    "TOPIC_PROPOSAL":("file-plus",125,"CURRICULUM"),
    "DELEGATION_RULE":("share-2",28,"SECURITY"),
    "SYSTEM_WORKSPACE":("grid",130,"WORKSPACE"),
    "ADMIN_WORKSPACE":("grid",131,"WORKSPACE"),
    "CONTENT_WORKSPACE":("grid",132,"WORKSPACE"),
    "TEACHER_WORKSPACE":("grid",133,"WORKSPACE"),
    "STUDENT_WORKSPACE":("grid",134,"WORKSPACE"),
    "PARENT_WORKSPACE":("grid",135,"WORKSPACE"),
    "ACHIEVEMENT":("award",140,"GAMIFICATION"),
    "REWARD":("gift",141,"GAMIFICATION"),"TITLE":("star",142,"GAMIFICATION"),
    "GAMIFICATION_RULE":("settings",143,"GAMIFICATION"),
    "REPORT":("bar-chart",150,"REPORTS"),
    "LEARNING_AREA":("layers",72,"CURRICULUM"),
}

WS = {"SYSTEM_WORKSPACE","ADMIN_WORKSPACE","CONTENT_WORKSPACE",
      "TEACHER_WORKSPACE","STUDENT_WORKSPACE","PARENT_WORKSPACE"}

# (resourceType, resourceLayer) — subtype removed (duplicates resourceLayer)
RESOURCE_MODEL = {
    "DASHBOARD":("SYSTEM","CONFIGURATION"),"SETTINGS":("SYSTEM","CONFIGURATION"),
    "SYSTEM_ADMIN":("SYSTEM","CONFIGURATION"),
    "AUDIT":("SYSTEM","INFRASTRUCTURE"),"SYSTEM_HEALTH":("SYSTEM","INFRASTRUCTURE"),
    "ACCESS_RECOVERY":("SYSTEM","INFRASTRUCTURE"),"REPORT":("SYSTEM","INFRASTRUCTURE"),
    "USER":("SYSTEM","ADMIN"),"ROLE":("SYSTEM","ADMIN"),"PERMISSION":("SYSTEM","ADMIN"),
    "SYSTEM_WORKSPACE":("SYSTEM","INTERNAL"),"ADMIN_WORKSPACE":("SYSTEM","INTERNAL"),
    "CONTENT_WORKSPACE":("SYSTEM","INTERNAL"),"TEACHER_WORKSPACE":("SYSTEM","INTERNAL"),
    "STUDENT_WORKSPACE":("SYSTEM","INTERNAL"),"PARENT_WORKSPACE":("SYSTEM","INTERNAL"),
    "SUBJECT":("DICTIONARY","PUBLIC"),"SUBJECT_TYPE":("DICTIONARY","PUBLIC"),
    "TAG":("DICTIONARY","PUBLIC"),"GRADE_SCALE":("DICTIONARY","PUBLIC"),
    "GRADE_VALUE":("DICTIONARY","PUBLIC"),"GRADE_RULE":("DICTIONARY","PUBLIC"),
    "GRADE_LEVEL":("DICTIONARY","PUBLIC"),"CLASS_TEMPLATE":("DICTIONARY","PUBLIC"),
    "CLASS_LETTER":("DICTIONARY","PUBLIC"),"SCHOOL":("DICTIONARY","PUBLIC"),
    "SCHOOL_CLASS":("DICTIONARY","PUBLIC"),"ACHIEVEMENT":("DICTIONARY","PUBLIC"),
    "REWARD":("DICTIONARY","PUBLIC"),"TITLE":("DICTIONARY","PUBLIC"),
    "GAMIFICATION_RULE":("DICTIONARY","PUBLIC"),
    "LEARNING_AREA":("DICTIONARY","PUBLIC"),
}
def _rm(rn):
    if rn in RESOURCE_MODEL: return RESOURCE_MODEL[rn]
    return ("BUSINESS","PUBLIC")

def mk_kind(rn, a):
    """Resource-aware kind resolution."""
    base = {
        "VIEW":"CRUD","CREATE":"CRUD","EDIT":"CRUD","DELETE":"CRUD","MANAGE":"CRUD",
        "EXPORT":"ACTION","GENERATE":"ACTION","SHARE":"ACTION","RESEND_INVITATION":"ACTION",
        "RESET_PASSWORD":"ACTION","FORCE_LOGOUT":"ACTION","VERIFY_EMAIL":"ACTION",
        "EMAIL_VERIFY":"ACTION","REVOKE":"ACTION","GRANT":"ACTION",
        "PERMISSION_ASSIGN":"ACTION","ASSIGN_PERMISSION":"ACTION",
        "PUBLISH":"LIFECYCLE","ARCHIVE":"LIFECYCLE","RESTORE":"LIFECYCLE",
        "ACTIVATE":"LIFECYCLE","DEACTIVATE":"LIFECYCLE","APPROVE":"LIFECYCLE",
        "REJECT":"LIFECYCLE","MODERATE":"LIFECYCLE","ANSWER":"LIFECYCLE",
        "ATTEMPT":"LIFECYCLE","REVIEW":"LIFECYCLE","ACCESS":"WORKSPACE_ACCESS",
    }
    # Resource-specific kind overrides
    OVERRIDE = {
        ("QUIZ","ASSIGN"): "LIFECYCLE",
    }
    return OVERRIDE.get((rn, a), base.get(a, "CRUD"))

def mk_tags(rn, a):
    """Resource-aware tags."""
    base = {
        "RESET_PASSWORD":["security"],"FORCE_LOGOUT":["security"],
        "REVOKE":["security"],"GRANT":["security"],
        "PERMISSION_ASSIGN":["security"],"ASSIGN_PERMISSION":["security"],
        "VERIFY_EMAIL":["security"],"EMAIL_VERIFY":["security"],
        "EXPORT":["export"],"GENERATE":["export"],
        "SHARE":["sharing"],"RESEND_INVITATION":["notification"],
        "ANSWER":["assessment"],"ATTEMPT":["assessment"],
        "ASSIGN":["assignment"],
    }
    OVERRIDE = {
        ("ROLE","ASSIGN"): ["security"],
        ("QUIZ","ASSIGN"): ["assignment"],
    }
    return OVERRIDE.get((rn, a), base.get(a))

RISK_MAP = {
    "VIEW":"LOW","ACCESS":"LOW",
    "CREATE":"MEDIUM","EDIT":"MEDIUM","MANAGE":"MEDIUM",
    "PUBLISH":"MEDIUM","ARCHIVE":"MEDIUM","RESTORE":"MEDIUM",
    "ACTIVATE":"MEDIUM","DEACTIVATE":"MEDIUM","MODERATE":"MEDIUM",
    "ANSWER":"MEDIUM","ATTEMPT":"MEDIUM","REVIEW":"MEDIUM",
    "VERIFY_EMAIL":"MEDIUM","EMAIL_VERIFY":"MEDIUM","RESEND_INVITATION":"MEDIUM",
    "SHARE":"HIGH","DELETE":"HIGH",
    # Audit security: export/generate may expose PII
    "EXPORT":"MEDIUM","GENERATE":"MEDIUM",
    # Security operations
    "RESET_PASSWORD":"CRITICAL","FORCE_LOGOUT":"CRITICAL",
    "ASSIGN":"CRITICAL","REVOKE":"CRITICAL","GRANT":"CRITICAL",
    "PERMISSION_ASSIGN":"CRITICAL","ASSIGN_PERMISSION":"CRITICAL",
}

ALIASES_MAP = {
    "USER_EMAIL_VERIFY":["USER_VERIFY_EMAIL"],
    "ROLE_ASSIGN_PERMISSION":["ROLE_PERMISSION_ASSIGN"],
    "SETTINGS_VIEW":["SETTINGS_MANAGE"],
    "ACCESS_RECOVERY_RESET_PASSWORD":["ACCESS_RECOVERY_MANAGE"],
    "SCHOOL_MANAGE":["SCHOOL_CREATE","SCHOOL_EDIT","SCHOOL_DELETE"],
    "SCHOOL_CLASS_MANAGE":["SCHOOL_CLASS_CREATE","SCHOOL_CLASS_EDIT","SCHOOL_CLASS_DELETE"],
    "STUDENT_GRADE_VIEW":["GRADE_VIEW"],"STUDENT_GRADE_CREATE":["GRADE_CREATE"],
    "STUDENT_GRADE_EDIT":["GRADE_EDIT"],"STUDENT_GRADE_APPROVE":["GRADE_APPROVE"],
    "STUDENT_GRADE_REJECT":["GRADE_REJECT"],
    "CURRICULUM_GRADE_SUBJECT_VIEW":["GRADE_SUBJECT_VIEW"],
    "CURRICULUM_GRADE_SUBJECT_CREATE":["GRADE_SUBJECT_CREATE"],
    "CURRICULUM_GRADE_SUBJECT_EDIT":["GRADE_SUBJECT_EDIT"],
    "CURRICULUM_GRADE_SUBJECT_DELETE":["GRADE_SUBJECT_DELETE"],
    "CURRICULUM_GRADE_SUBJECT_ACTIVATE":["GRADE_SUBJECT_PUBLISH","GRADE_SUBJECT_RESTORE"],
    "CURRICULUM_GRADE_SUBJECT_DEACTIVATE":["GRADE_SUBJECT_ARCHIVE"],
}

NO_REQ = {"VIEW","ACCESS"}
IMPLIES_VIEW = {"MANAGE"}
EXTRA_REQ = {"PUBLISH": ["EDIT"], "PERMISSION_ASSIGN": ["ASSIGN_PERMISSION"]}
# Breaking: all destructive ops + critical security ops
BREAKING = {"DELETE","PERMISSION_ASSIGN","ASSIGN_PERMISSION","GRANT","REVOKE"}
BREAKING_OVERRIDE = {("ROLE","ASSIGN"): True}  # ROLE_ASSIGN is breaking; QUIZ_ASSIGN is not
MIG_REQ = {"PERMISSION_ASSIGN","ASSIGN_PERMISSION","DELETE"}
# Audit: DELETE is REQUIRED (data loss), EXPORT REQUIRED (PII), security ops REQUIRED
AUDIT_MAP = {
    "VIEW":"NONE","ANSWER":"NONE","ATTEMPT":"NONE",
    "DELETE":"REQUIRED","EXPORT":"REQUIRED","GENERATE":"REQUIRED",
    "SHARE":"OPTIONAL","RESEND_INVITATION":"OPTIONAL",
    "VERIFY_EMAIL":"OPTIONAL","EMAIL_VERIFY":"OPTIONAL",
    "RESET_PASSWORD":"REQUIRED","FORCE_LOGOUT":"REQUIRED",
    "ASSIGN":"REQUIRED","REVOKE":"REQUIRED","GRANT":"REQUIRED",
    "PERMISSION_ASSIGN":"REQUIRED","ASSIGN_PERMISSION":"REQUIRED",
}
SELF_OWN = {"TEACHER_PROFILE","STUDENT_PROFILE","PARENT_PROFILE"}
SCOPE_SELF = {"ANSWER","ATTEMPT"}


def mk_lifecycle(perm):
    lc = CommentedMap()
    s = perm.get("status","ACTIVE")
    s = s.upper() if isinstance(s,str) else "ACTIVE"
    if perm.get("deprecated") or s=="DEPRECATED":
        lc["status"]="DEPRECATED"
        repl = perm.get("replacement") or perm.get("replacementPermissionCode")
        if repl: lc["replacement"]=repl
        dsv = perm.get("deprecatedSinceVersion")
        if dsv is not None: lc["deprecatedSinceVersion"]=int(dsv)
    elif perm.get("lifecycle") and isinstance(perm["lifecycle"],dict):
        lc["status"]=perm["lifecycle"].get("status","ACTIVE")
        r=perm["lifecycle"].get("replacement")
        if r: lc["replacement"]=r
        d=perm["lifecycle"].get("deprecatedSinceVersion")
        if d is not None: lc["deprecatedSinceVersion"]=int(d)
    else:
        lc["status"]="ACTIVE"
    return lc

def mk_vis(action,rn,lc_s):
    if lc_s=="DEPRECATED": return "HIDDEN"
    if action=="ACCESS" and rn in WS: return "INTERNAL"
    return None

def mk_audit(a): return AUDIT_MAP.get(a)
def mk_own(rn,a):
    if rn in SELF_OWN and a=="EDIT": return "SELF"
    return None
def mk_scope(rn,a,_m):
    if a in SCOPE_SELF: return CommentedSeq(["SELF"])
    return None
def mk_req(rn,a,dr):
    if a in NO_REQ: return None
    if a in IMPLIES_VIEW: return None
    r=[]
    if dr: r=list(dr)
    for e in EXTRA_REQ.get(a,[]):
        ec=f"{rn}_{e}"
        if ec not in r: r.append(ec)
    return CommentedSeq(r) if r else None
def mk_impl(rn,a):
    if a in IMPLIES_VIEW: return CommentedSeq([f"{rn}_VIEW"])
    return None
def mk_brk(rn, a):
    if (rn, a) in BREAKING_OVERRIDE: return BREAKING_OVERRIDE[(rn, a)]
    return a in BREAKING or None
def mk_mig(a): return a in MIG_REQ or None
def mk_rtype(rn,_old_res): return _rm(rn)[0]
def mk_rlayer(rn,_old_res): return _rm(rn)[1]

def res_defaults(rn,_old_res):
    vc=f"{rn}_VIEW"
    rtype, rlayer = _rm(rn)
    if rn in WS:
        return {"defaultRequires":None,"defaultScope":CommentedSeq(["GLOBAL"]),
                "defaultOwnership":"ANY","defaultAudit":"NONE","defaultVisibility":"INTERNAL"}
    d={"defaultScope":None,"defaultOwnership":"ANY","defaultAudit":"OPTIONAL",
       "defaultVisibility":"PUBLIC","defaultRequires":CommentedSeq([vc])}
    if rtype=="BUSINESS": d["defaultScope"]=CommentedSeq(["SCHOOL"])
    else: d["defaultScope"]=CommentedSeq(["GLOBAL"])
    return d

# =============================================================================
# Main
# =============================================================================
yaml=YAML()
yaml.preserve_quotes=True
yaml.indent(mapping=2,sequence=4,offset=2)
yaml.width=4096

print(f"Reading: {INPUT}")
with open(INPUT,"r",encoding="utf-8") as f:
    data=yaml.load(f)

out=CommentedMap()
out["catalogVersion"]=int(data.get("catalogVersion",5) or 5)
out["schemaVersion"]=3
out["catalogHash"]="<run validate-permission-catalog.py --fix-hash>"
c=CommentedMap()
c["forbidPermissionIdReuse"]=True;c["forbidResourceIdReuse"]=True
c["forbidPermissionRenameWithoutAlias"]=True;c["deprecatedRetentionVersions"]=3
c["requireLifecycle"]=True;c["defaultFieldInheritance"]=True
out["compatibility"]=c
g=CommentedMap();g["java"]=True;g["typescript"]=True;g["documentation"]=True
out["generation"]=g
cn=CommentedMap();cn["displayNameMaxLength"]=120;cn["shortDescriptionMaxLength"]=200
cn["longDescriptionMaxLength"]=2000;cn["technicalDescriptionMaxLength"]=500
out["constraints"]=cn

old_res=data.get("resources",{})
new_res=CommentedMap()

for rn,res in old_res.items():
    if not isinstance(res,dict): continue
    nr=CommentedMap()
    rid=RID_MAP.get(rn);ow=OWNER_MAP.get(rn);uic=UI_MAP.get(rn)
    if rid: nr["resourceId"]=rid
    if ow: nr["owner"]=ow
    nr["resourceType"]=mk_rtype(rn,res)
    nr["resourceLayer"]=mk_rlayer(rn,res)
    # subtype removed — duplicated resourceLayer
    # Overrides: COURSE is an educational entity → CURRICULUM, not ASSESSMENT
    DOMAIN_OVERRIDE = {"COURSE": "CURRICULUM"}
    CATEGORY_OVERRIDE = {"COURSE": "CURRICULUM"}
    for f in["domain","category","kind"]:
        if f in res: nr[f]=res[f]
    if rn in DOMAIN_OVERRIDE:
        nr["domain"] = DOMAIN_OVERRIDE[rn]
    if rn in CATEGORY_OVERRIDE:
        nr["category"] = CATEGORY_OVERRIDE[rn]
    if uic:
        ub=CommentedMap();ub["icon"]=uic[0];ub["order"]=uic[1];ub["navigationGroup"]=uic[2]
        nr["ui"]=ub
    defs=res_defaults(rn,res)
    for dk in("defaultRequires","defaultScope","defaultOwnership","defaultAudit","defaultVisibility"):
        dv=defs.get(dk)
        if dv is not None: nr[dk]=dv
    perms=res.get("permissions",[])
    if perms and isinstance(perms,list):
        nps=CommentedSeq()
        for perm in perms:
            if not isinstance(perm,dict): continue
            a=perm.get("action","")
            p=CommentedMap()
            lc=mk_lifecycle(perm);lc_s=lc.get("status","ACTIVE")
            p["action"]=a
            p["id"]=perm["id"]
            p["kind"]=mk_kind(rn,a)
            p["displayName"]=perm["displayName"]
            p["shortDescription"]=perm["shortDescription"]
            p["longDescription"]=perm.get("longDescription","")
            p["technicalDescription"]=perm.get("description",perm.get("technicalDescription",""))
            p["risk"]=RISK_MAP.get(a,"MEDIUM")
            p["lifecycle"]=lc
            p["sinceVersion"]=perm.get("sinceVersion",1)
            cd=f"{rn}_{a}"
            v=mk_vis(a,rn,lc_s)
            if v is not None: p["visibility"]=v
            au=mk_audit(a)
            if au is not None: p["audit"]=au
            ow2=mk_own(rn,a)
            if ow2 is not None: p["ownership"]=ow2
            sc=mk_scope(rn,a,res.get("model"))
            if sc is not None: p["scope"]=sc
            tg=mk_tags(rn,a)
            if tg is not None: p["tags"]=CommentedSeq(tg)
            rq=mk_req(rn,a,defs.get("defaultRequires"))
            if rq is not None:
                dr=defs.get("defaultRequires")
                if dr is not None and list(rq)==list(dr): pass
                else: p["requires"]=rq
            im=mk_impl(rn,a)
            if im is not None: p["implies"]=im
            br=mk_brk(rn, a)
            if br is not None: p["breaking"]=br
            mg=mk_mig(a)
            if mg is not None: p["migrationRequired"]=mg
            if cd in ALIASES_MAP: p["aliases"]=CommentedSeq(ALIASES_MAP[cd])
            nps.append(p)
        nr["permissions"]=nps
    new_res[rn]=nr

out["resources"]=new_res

# Owner documentation header
OWNER_DOC = """# =============================================================================
# Owner Field — Semantic Definition
# =============================================================================
#
# The `owner` field identifies the logical bounded context (functional module)
# that owns the resource. It corresponds to the bounded context from
# Domain-Driven Design (DDD).
#
# Owner is used for documentation, search, and analysis purposes only.
#
# Owner is NOT:
#   - a development team name
#   - a GitHub repository
#   - a Java package or Maven module
#   - a microservice name
#   - an RBAC dimension
#
# Owner IS:
#   - a logical bounded context (DDD)
#   - a navigation key for the permission catalog
#   - a filter for documentation generation
#   - a grouping key for architecture diagrams
#
# Owner does NOT affect:
#   - permission evaluation
#   - authorization decisions
#   - role assignment
#   - access control
#
# Owner examples:
#   authorization   — user, role, permission management
#   organization    — schools, memberships, invitations
#   curriculum      — subjects, topics, chapters, lessons, courses
#   assessment      — quizzes, questions, grades
#   gamification    — achievements, rewards, titles
#   reporting       — reports and analytics
#   audit           — audit log
#   settings        — platform configuration
#   dashboard       — dashboard widgets
#   infrastructure  — system health
#
# =============================================================================
# domain vs category
# =============================================================================
#
# domain:
#   Business bounded context (DDD). Identifies which part of the domain
#   the resource belongs to. Examples: CURRICULUM, ASSESSMENT, SECURITY.
#
# category:
#   Documentation/UI grouping. Determines where the resource appears in
#   admin panel navigation. Examples: CURRICULUM, REPORTS, USERS, SETTINGS.
#
# domain and category often have the same value, but they serve different
# purposes: domain identifies business ownership, category identifies
# UI placement. A resource can belong to one domain but be displayed in
# a different category (e.g., SYSTEM_ADMIN has domain=SYSTEM,
# category=SECURITY).
#
# =============================================================================
# Course Domain
# =============================================================================
#
# COURSE is placed in the CURRICULUM domain (not ASSESSMENT) because:
#   - COURSE represents an educational program (topics, chapters, lessons)
#   - Assessment domain is reserved for evaluation entities (quiz, question, grade)
#   - Course is a learning container, not an assessment container
#
# Accordingly, COURSE has domain=CURRICULUM and category=CURRICULUM.
#
# =============================================================================
"""

print(f"Writing: {OUTPUT}")
with open(OUTPUT,"w",encoding="utf-8") as f:
    f.write(OWNER_DOC)
    yaml.dump(out,f)

tp=sum(len(r.get("permissions",[])) for r in out.get("resources",{}).values() if isinstance(r,dict))
print(f"Done! Resources: {len(out.get('resources',{}))}, Permissions: {tp}")
