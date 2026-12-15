"""Tag open postings with career paths, location, level, term, and class year.

Free and rule-based: no AI calls. Runs after fetch.py and rewrites:
  data/tags.csv          one row per open posting: paths, region, level, term, class_year
  data/student_jobs.csv  open intern / new grad / entry roles with those tags, US first, newest first

Path IDs match the Career Path Map (data/paths.csv). Rules read the title first, then the
department, and keep up to three paths per posting. Anything the rules miss is left blank
for AI tagging to fill in later.
"""
import csv, json, os, re

from fetch import fed_level

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")

# (path_id, pattern). Order matters only for ties: earlier rules win the first slot.
RULES = [
    ("ib", r"investment bank|banking (associate|analyst) (summer|graduate|program|internship)|\bbanking (summer|internship|ignite|graduate)|u\.s\. banking|global banking (analyst|summer)|summer (financial )?analyst.*(advisory|corporate finance|m&a|coverage|industry group)|\bibd\b|mergers|\bm&a\b|\becm\b|\bdcm\b|equity capital markets|debt capital markets|financial sponsors|(summer|financial|banking) analyst.*(bank|advisory|m&a|coverage)|corporate finance.*(analyst|associate|intern)(?=.*(advisory|bank|class of))"),
    ("restructuring", r"restructuring|turnaround|distressed"),
    ("lev_fin", r"leveraged finance|high yield|\blevfin\b"),
    ("corp_banking", r"corporate banking|global banking|corporate and investment bank"),
    ("pe", r"private equity|buyout|\bpe (analyst|associate)"),
    ("growth_eq", r"growth equity"),
    ("vc", r"venture capital|\bventures? (analyst|associate|fellow|scout|intern)|\bvc (analyst|associate|fellow|scout|intern)"),
    ("private_credit", r"private credit|direct lending|private debt|credit (investing|investments)"),
    ("re_finance", r"real estate (investment|acquisitions|finance|private equity|debt|credit)|\breit\b|real estate.*(summer analyst|analyst program)"),
    ("sales_trading", r"sales (&|and) trading|\btrader\b|\btrading (analyst|associate|intern|desk)|markets (analyst|associate|summer)|global markets|\bs&t\b|execution trader"),
    ("quant", r"\bquant|quantitative (research|trad|analyst|develop|strateg)|algorithmic trading|systematic"),
    ("equity_research", r"equity research|research associate.*equit|investment research"),
    ("hedge_fund", r"hedge fund|long/short|fundamental (analyst|research)"),
    ("asset_mgmt", r"asset management|investment management|portfolio (analyst|associate|manag)|investment (analyst|associate|strategist)|fund analyst|multi-asset|fixed income (analyst|associate)(?!.*research)"),
    ("wealth_mgmt", r"wealth|advisor development|financial solutions advisor|financial (advisor|adviser|planner|planning consultant)|private (client|banker|banking)|client service associate"),
    ("credit_ratings", r"ratings? analyst|credit research|rating agency"),
    ("commercial_banking", r"commercial bank|credit (analyst|underwrit|officer)|relationship (banker|analyst|manager.*bank)|lending|loan (officer|analyst)|treasury management"),
    ("fund_ops", r"fund (account|operations|admin|control)|investment operations|middle office|\bnav\b|fund controller"),
    ("capital_raising", r"capital (formation|raising)|\blp relations|fundraising.*fund|placement agent"),
    ("corp_dev", r"corporate development|\bcorp ?dev\b|\bm&a (analyst|associate)"),
    ("strat_fin", r"strategic finance|business finance|finance business partner|\bstrat ?fin\b"),
    ("fpa", r"\bfp&a\b|financial planning (&|and) analysis|financial analyst|finance (analyst|associate|intern|rotation|development|leadership)|\bfldp\b|\bfdp\b|financial planning and controls|budget analyst|cost analyst"),
    ("treasury", r"treasury(?! management)|cash management|capital markets (analyst|associate)(?!.*bank)"),
    ("investor_relations", r"investor relations"),
    ("valuation_advisory", r"valuation|transaction (advisory|services)|due diligence|\bdeals\b|financial advisory(?! services)"),
    ("crypto", r"\bcrypto(?!log)|blockchain|web3|digital asset|\bdefi\b|on-?chain|\btoken|stablecoin|bitcoin|ethereum|solana"),
    ("tech_consulting", r"digital transformation|(technology|\bit\b|implementation|salesforce|workday|\bsap\b|servicenow|oracle|cloud|digital|d365|erp) (consult|advisor)|technical consultant|solution consultant(?=.*implement)"),
    ("econ_consulting", r"economic (consult|analyst|associate)|litigation consult|economics (analyst|associate)"),
    ("hr_consulting", r"benefits (consult|analyst)|health (&|and) benefits|\bh&b\b|total rewards|retirement consult"),
    ("mgmt_consulting", r"management consult|change management|strategy consult|associate consultant|\bconsulting (analyst|associate|intern)|business analyst.*consult|value creation|\bstrategy&|engagement manager"),
    ("big4_advisory", r"advisory (associate|intern|analyst|staff)|risk advisory|risk assurance|forensic"),
    ("corp_strategy", r"corporate strategy|strategy (analyst|associate|intern|manager)(?!.*operations)|strategic planning|strategic initiatives"),
    ("bizops", r"biz ?ops|\bcoo (summer|intern|program|office)|chief operating office|business operations|strategy (&|and) operations|\bs&o\b|strategy & ops|business strategy (&|and) operations|operations strategy"),
    ("chief_of_staff", r"chief of staff|founder'?s associate|business associate"),
    ("gtm_strategy", r"go-?to-?market|\bgtm\b"),
    ("pricing", r"pricing|monetization"),
    ("revops", r"revenue operations|\brevops\b|sales operations|\bsales ops\b|deal desk|sales strategy (&|and) operations|gtm operations"),
    ("program_mgmt", r"program (manager|coordinator|analyst|associate)|project (manager|coordinator|analyst|associate)|\bpmo\b|technical program"),
    ("ops_supply_chain", r"supply chain|procurement|logistics|sourcing|purchasing|demand planning|inventory|fulfillment|operations (analyst|associate|intern|specialist|coordinator|rotational)|business operations analyst"),
    ("sales_dev", r"\bsdr\b|\bbdr\b|\b(m|l)dr\b|(sales|business|account|market|growth|lead) development (rep|representative|associate|specialist|executive)|sales development|account development (rep|representative|executive|associate|specialist)|inside sales|lead generation (rep|representative|specialist|associate)|outbound (sales|rep)"),
    ("account_exec", r"account executive|sales trainee|\bae\b|sales (representative|associate|intern|executive|specialist)|\bseller\b|territory (manager|rep)|sales consultant"),
    ("bd_partnerships", r"business development(?! rep)|\bpartnerships?\b|alliances|\bbd (associate|analyst|manager)|channel (manager|sales)"),
    ("customer_success", r"customer success|account manag|client (success|associate|partner)|relationship manager(?!.*bank)|onboarding (specialist|manager)|implementation (manager|specialist)"),
    ("solutions_eng", r"solutions? (engineer|consultant|architect)|sales engineer|pre-?sales|forward deployed"),
    ("sales_enablement", r"enablement"),
    ("product_marketing", r"product marketing|\bpmm\b"),
    ("growth_marketing", r"growth (market|manager|associate|analyst)|performance market|(?<!trade )(?<!facilities )lifecycle (market|manager|specialist|associate|analyst|marketing)|paid (media|social|search)|acquisition market|\bseo\b|\bsem\b|demand gen|user acquisition|crm market|email market"),
    ("marketing_ops", r"marketing operations|marketing automation|\bmops\b"),
    ("marketing_analytics", r"consumer insights|market research|marketing analyt|insights (analyst|manager)|customer insights"),
    ("brand_marketing", r"brand (manag|market|associate|strateg)|marketing (coordinator|associate|intern|specialist|manager|rotational|analyst)|associate marketing manager"),
    ("social_content", r"social media|content (creator|strateg|market|writer|producer|manager)|communications|\bpr\b|public relations|copywriter|editor|journalis|creative (associate|strategist)"),
    ("advertising", r"media (planner|buyer|planning)|advertising|ad sales|agency"),
    ("event_marketing", r"\bevents?\b|experiential"),
    ("product_mgmt", r"product manag|\bapm\b|product owner|associate product|product lead|product (analyst|operations)"),
    ("product_design", r"(product|ux|ui|visual|interaction) design|ux research|user research|design research"),
    ("data_science", r"data scien|machine learning|\bml\b|applied scientist|research scientist|\bai (engineer|scientist|researcher)"),
    ("data_analytics", r"data analy|data visuali|business intelligence|\bbi (analyst|developer)|analytics (analyst|associate|engineer|intern|manager)|insights analyst|reporting analyst|business analyst(?!.*consult)"),
    ("internal_audit", r"internal audit|\bsox\b|internal controls|it audit"),
    ("audit", r"\baudit(?!.*internal)|assurance(?!.*risk)"),
    ("tax", r"\btax\b"),
    ("corp_accounting", r"accountant|accounting|controller|general ledger|accounts (payable|receivable)|revenue (accounting|recognition)|financial reporting|technical accounting"),
    ("fraud_trust_safety", r"fraud|trust (&|and) safety|\bt&s\b|content moderat|risk operations|integrity|disputes"),
    ("risk_compliance", r"compliance|\baml\b|\bkyc\b|\bbsa\b|risk (analyst|manag|associate|intern|officer|specialist)|regulatory|sanctions|model risk|credit risk|market risk|operational risk"),
    ("insurance_actuarial", r"actuar|underwrit(?!.*credit)|claims (adjuster|analyst|specialist)|insurance (analyst|associate)"),
    ("real_estate", r"leasing|property manag|real estate|asset manager.*(property|real estate)|(real estate|land|property|multifamily|residential) development|development (analyst|associate|manager)(?=.*(real estate|property|land|multifamily|acquisitions))|real estate brokerage|commercial brokerage|cre\b"),
    ("software_eng", r"software (engineer|developer|development)|\bswe\b|(front|back)[- ]?end|full[- ]?stack|\bdeveloper\b|mobile engineer|(ios|android) engineer|platform engineer|infrastructure engineer|site reliability|\bsre\b|devops"),
    ("it_cyber", r"\bit (analyst|specialist|support|technician|intern)|security (analyst|engineer|operations)|cyber|help ?desk|systems? (administrator|analyst)|network (engineer|administrator)|desktop support"),
    ("people_analytics", r"people analytics|compensation (analyst|specialist)|\bhris\b|workforce planning|hr data"),
    ("people_hr", r"recruit(er|ing)|sourcer|talent acquisition|\bhr\b|human resources|people (operations|partner|team|business partner)|employee experience|learning (&|and) development"),
    ("legal", r"paralegal|\blegal\b|counsel|attorney|contracts (manager|associate|specialist)|law clerk"),
    ("public_policy", r"policy (analyst|associate|advisor|manager|intern)|government (affairs|relations)|public policy"),
    ("public_affairs", r"public affairs|press (assistant|secretary)"),
    ("nonprofit", r"nonprofit|non-profit|fundrais|philanthrop|development (associate|coordinator|officer)(?=.*(donor|giving|nonprofit))"),
    ("esg", r"sustainab|\besg\b|climate|decarboni|carbon"),
    ("healthcare_admin", r"revenue cycle|healthcare (analyst|operations|admin)|clinic(al)? operations|practice manager|patient (access|services)"),
    ("merchandising", r"merchandis|\bbuyer\b|assortment|allocation analyst|planner(?=.*(merch|retail|product))"),
    ("media_business", r"business affairs|content strategy|production (coordinator|assistant)|programming|development (executive|coordinator)(?=.*(film|tv|content))"),
    ("sports_business", r"ticket(ing)? sales|sports|athlete|team operations|stadium"),
    ("startup_generalist", r"generalist|founding (team|member|operator|gtm|account)"),
    ("econ_research", r"\beconomist\b|economic research|macro (research|strateg)"),
    ("fin_regulation", r"bank examiner|financial examiner|examiner|regulat(or|ory) (analyst|specialist)"),
    ("intelligence", r"(?<!business )(?<!market )(?<!competitive )(?<!threat )intelligence (analyst|specialist|professional)|all-source|targeting analyst|\bosint\b"),
    ("gov_contracting", r"contract specialist|contracting officer|acquisition (analyst|specialist)"),
    ("gov_consulting", r"federal (consult|civilian|practice)|public sector (consult|advisory)|\bgovcon\b|mission (engagement|analyst)"),
    ("gov_statistics", r"statistician|survey (methodolog|statistic)"),
]
FEDERAL = [
    ("fed_program_analysis", r"management (and|&) program analyst|program analyst|management analyst|program specialist"),
    ("gov_budget", r"budget (analyst|specialist|officer)|financial management (analyst|specialist)|financial administrat"),
    ("gov_audit", r"\bauditor\b|inspector general|audit(ing)? specialist"),
    ("tax_enforcement", r"revenue (agent|officer)|tax (examiner|specialist|compliance)"),
    ("fin_crimes", r"financial (investigator|crimes)|criminal investigator(?=.*(irs|treasury|financ))"),
    ("fed_law_enforcement", r"special agent|border patrol|criminal investigator|police officer|deputy u\.?s\.? marshal|"
                            r"correctional officer|customs and border|federal air marshal"),
    ("gov_contracting", r"contract specialist|contracting officer|procurement analyst|acquisition specialist|purchasing agent"),
    ("grants_mgmt", r"grants? (management )?specialist|grants? (analyst|officer)"),
    ("public_affairs", r"public affairs specialist"),
    ("gov_tech_cyber", r"information technology specialist|\bit specialist"),
    ("intl_development", r"international (trade|relations|program) specialist|foreign affairs"),
    ("fin_regulation", r"financial institution examiner|securities compliance|bank examiner"),
    ("gov_statistics", r"\bstatistician\b|mathematical statistician"),
]
RULES[:0] = FEDERAL
RULES += [
    ("rotational_program", r"rotational|rotation program|leadership development (program|associate|analyst)|\bldp\b|\bfldp\b|\b(analyst|associate|leadership|finance|management) development program"),
    ("business_analyst", r"\bbusiness (systems |intelligence |process )?analyst"),
    ("product_ops", r"product operations|product ops|launch operations"),
    ("corp_comms", r"\bcommunications (associate|coordinator|specialist|manager|intern|analyst|lead)|public relations|\bpr (associate|coordinator|intern|specialist)|media relations|corporate communications"),
    ("procurement", r"procurement|strategic sourcing|\bsourcing (analyst|specialist|associate|manager)|\bbuyer\b|purchasing|category (manager|analyst|management)"),
    ("energy_commodities", r"\benergy (trading|trader|analyst|markets|origination)|commodit(y|ies)|power (markets|trading)|\bgas (trading|marketing)|\borigination (analyst|associate)"),
    ("education_programs", r"teaching fellow|corps member|teach for america|\bteacher\b|education (program|fellow)|\btutor\b"),
]
RULES += [
    ("ml_eng", r"machine learning (engineer|intern)|\bml (engineer|intern)|\bai (engineer|intern)|applied (ai|ml)|deep learning|\bllm\b|computer vision|\bnlp\b"),
    ("data_eng", r"data engineer|analytics engineer|\betl\b|data platform|data infrastructure"),
    ("hardware_eng", r"electrical engineer|hardware (engineer|design)|embedded|firmware|\bfpga\b|\basic\b|circuit|\bpcb\b|\brf (engineer|design)|signal processing|power electronics|silicon (design|validation|engineer)|chip design|design verification|semiconductor|\bee intern"),
    ("mech_eng", r"mechanical (engineer|design)|thermal engineer|\bhvac\b|mechatronic|design engineer(?!.*(software|electrical))"),
    ("aero_eng", r"aerospace|aeronautic|avionics|propulsion|flight (test|sciences)|spacecraft|satellite|launch vehicle|\bgnc\b|guidance,? navigation"),
    ("civil_eng", r"civil engineer|structural engineer|geotechnical|transportation engineer|water resources|construction (engineer|management|project|manager|intern)|site engineer|\bsurveyor|\bestimator|field engineer(?=.*construct)"),
    ("chem_eng", r"chemical engineer|process engineer|materials (engineer|scientist)|polymer|metallurg|refinery"),
    ("biomed_eng", r"biomedical|bioengineer|medical device|clinical engineer"),
    ("manufacturing_eng", r"manufacturing engineer|industrial engineer|quality (engineer|assurance engineer)|production engineer|supplier quality|reliability engineer|test engineer|\blean\b|continuous improvement"),
    ("robotics", r"robotic|autonomy|perception (engineer|intern)|controls engineer|automation engineer|\bplc\b"),
    ("env_eng", r"environmental (engineer|scientist|specialist|analyst|health|intern)|\behs\b|water quality|ecolog|conservation|wildlife|forestry|geolog|hydrolog|geoscien|\bgis (analyst|technician|intern|specialist)"),
    ("life_sci_research", r"lab(oratory)? (technician|associate|assistant|intern)|research (associate|assistant|technician)(?=.*(bio|lab|cell|molec|chem|immun|genom|scien))|biolog|biochem|molecular|cell (biology|culture|therapy)|genomic|immunolog|microbiolog|neurosci|bioinformatic|\bchemist\b|biotech|protein|assay"),
    ("physical_sci", r"physicist|\bphysics\b|optics|photonic|quantum (research|engineer|hardware|scientist)|astronom|mathematician|applied math"),
    ("clinical_research", r"clinical (research|trial|data|study)|\bcra\b|regulatory affairs|pharmacovigilance|medical (affairs|science liaison|writer)"),
    ("healthcare_clinical", r"\bnurs(e|ing)\b|\brn\b|physician assistant|pharmac(ist|y (intern|technician|resident))|physical therap|occupational therap|medical assistant|patient care|\bdental|radiolog|respiratory therap|\bemt\b|paramedic|dietitian|sonograph|phlebotom|medical scribe|caregiver|\bcna\b"),
    ("psych_social", r"psycholog|social work|case manager|behavior(al)? (therap|tech|analyst|health)|\baba\b|\bmental health|counselor|youth (program|worker|development)|community health worker"),
    ("graphic_design", r"graphic design|visual designer|brand design|motion (design|graphics)|illustrat|art director|creative (designer|intern|production)|animator|\b3d artist|game (artist|designer)"),
    ("writing_editorial", r"copywrit|content writer|(?<!video )\beditor\b|editorial|journalis|reporter|technical writer|proofread|\bwriter\b"),
    ("film_video", r"video (producer|editor|production|intern)|videograph|\bfilm\b|cinematograph|post[- ]production|camera|broadcast|podcast|audio (engineer|producer)|sound (design|engineer)"),
    ("architecture", r"architect(ural)? (designer|intern|assistant)|\barchitect\b(?!.*(software|solution|cloud|data|enterprise|security|system|salesforce|network|infrastructure))|interior design|landscape architect|urban design"),
    ("fashion", r"fashion|apparel (design|develop)|textile|\bstylist\b|footwear (design|develop)"),
    ("arts_culture", r"\bmusic\b|museum|curator|curatorial|gallery|arts administration|theat(er|re)|performing arts|orchestra"),
    ("hospitality", r"\bhotel|hospitality|front desk|guest (services|experience)|concierge|restaurant (manager|operations)|culinary|\bchef\b|food (and|&) beverage|event (coordinator|planner|planning)|travel (agent|coordinator|consultant)"),
    ("aviation_ops", r"\bpilot\b(?!.*program)|aviation|airline|flight attendant|air traffic|cadet pilot"),
    ("agriculture_food", r"agricultur|agronom|food scien|\bcrop|\bfarm\b|horticult|animal (science|health|care)|veterinar"),
]
RULES.append(("customer_ops", r"customer experience|customer support|customer operations|support (specialist|associate|"
                             r"agent|representative)|community (associate|manager)|member services"))
RULES.append(("eng_other", r"engineer|technician|mechanic|machinist|drafter|\bcad\b|fabricat|assembl|welder|"
                          r"electrician|scientist|lab |laborator|\bphd\b|chemist|biolog|physic|manufactur|"
                          r"maintenance|repair|apprentice(ship)?$|production (worker|operator|associate)"))
# Titles the rules above missed that still name a field
RULES += [
    ("account_exec", r"\bsales\b(?!.*(engineer|operations|ops|analyst|enablement|marketing))"),
    ("legal", r"\bcontracts? (intern|analyst|administrator|specialist|associate)|\bparalegal"),
    ("growth_marketing", r"digital growth|growth (intern|analyst|associate|marketing)"),
    ("customer_ops", r"member experience|client experience"),
]
COMPILED = [(pid, re.compile(rx, re.I)) for pid, rx in RULES]
# "Consultant" alone reads as consulting, but these are sales, benefits, tech or service jobs with that word in them
NOT_MC = re.compile(r"\b(sales|benefits?|educational|education|technology|technical|implementation|it|salesforce|solutions?|beauty|"
                    r"travel|insurance|retirement|wellness|leasing|design|customer|support|recruit\w*|staffing|hr|erp|sap|"
                    r"oracle|workday|software|application|integration|product|marketing|retail|mortgage|loan|real estate|"
                    r"fitness|nutrition|lactation|admissions|energy|solar)\s+(sales\s+)?consultant", re.I)
TECH_ARCH = re.compile(r"software|solution|cloud|data|enterprise|security|system|salesforce|network|infrastructure|technical|platform|\bit\b|ai\b", re.I)

# Titles that say nothing about the path on their own ("Analyst", "Associate") borrow from the
# company's own path list in feeds.csv. Kept off for engineering-only titles.
GENERIC = re.compile(r"^\W*(20\d\d\s+)?(summer\s+)?(full[- ]time\s+)?(junior\s+|business\s+)?(analyst|associate|consultant|intern(ship)?|analyst program|"
                     r"associate program|summer analyst|summer associate|new grad|graduate program)"
                     r"(\s+(program|class))?(\s*[-–(,].*)?$", re.I)

INTERN = re.compile(r"\b(intern(ship)?s?|co-?op|summer (analyst|associate|financial analyst|intern|program)|apprentice(ship)?|"
                    r"off-?cycle|placement|working student|werkstudent|stagiaire|praktikum|estudiante en pr[aá]ctica)\b", re.I)
NEWGRAD = re.compile(r"\b(new ?grad(uate)?s?|university grad(uate)?|campus(?! (recruit|sourc|relations|program manager))|early[- ]career|entry[- ]level|graduate (program|scheme|trainee)|"
                     r"rotational|leadership development|development program|analyst program|associate program|class of 20\d\d|"
                     r"recent grad(uate)?s?|(summer |fall )?20(2[6-9]) (full[- ]time|analyst|associate|graduates?|grads?|start)|trainee|fellowship)\b", re.I)
ENTRY = re.compile(r"\b(sdr|bdr|(sales|business|account|market|lead|growth) development (rep(resentative)?|associate|specialist|executive|consultant)|"
                   r"(sales|business|account|market) development(?! (engineer|manager|director|lead))|inside sales (rep(resentative)?|associate|specialist|consultant|account executive)?|"
                   r"associate account (executive|manager)|junior|jr\.?|analyst,? (i|1)|associate,? (i|1)|engineer,? (i|1)|level (i|1)|entry)\b", re.I)
SENIOR = re.compile(r"\b(senior|sr\.?|staff|principal|lead|manager|director|head of|vp|vice president|chief|executive director|"
                    r"managing director|partner|counsel|architect|expert|experienced|lateral|iii|iv)\b", re.I)
# "Analyst II", "SDR II": usually 1 to 3 years in. Not hidden, shown as a stretch.
LEVEL_TWO = re.compile(r"\b(ii|2)\s*(\(|,|-|$)|\b(ii|level 2)\b", re.I)
# Word boundaries matter: a bare "intern" also matched "International" and "Internal", which let "Senior Analyst,
# Internal Audit" and "Associate Director, International" through as open to students
SENIOR_OK = re.compile(r"\b(assistant manager|associate manager|account manager|chief of staff|associate product manager|"
                       r"leadership development (program|rotation)|lead development|lead generation|lead gen|intern(ship)?s?)\b", re.I)

# Titles that are usually open to new grads even when the posting doesn't say how many years it wants.
# Only counted when the title also maps to a career path, so a retail cashier or a hospital aide doesn't slip in.
ENTRY_TYPE = re.compile(r"\b(representative|rep|coordinator|analyst|associate|assistant|specialist|trainee|junior|apprentice|"
                        r"associate consultant|consultant|account executive|recruiter|sourcer|copywriter|designer|engineer (i|1))\b", re.I)
NOT_CAREER = re.compile(r"\b(part[- ]time|seasonal|retail|store|cashier|warehouse|driver|cdl|technician|mechanic|medical assistant|"
                        r"patient|caregiver|nurse aide|\bcna\b|housekeep|cook|chef|server|barista|bartender|dishwasher|security officer|"
                        r"guard|custodian|janitor|cleaner|crew member|team member|teller|bank teller|stocker|picker|packer|loader|"
                        r"forklift|laborer|installer|delivery|courier|merchandiser|lifeguard|pharmacy tech|dental|phlebotom|therapist|"
                        r"inventory associate|flow associate|fulfillment associate|insurance agent|in-home sales|"
                        r"physician|surgeon|attorney|professor|teacher assistant|substitute|tutor|nanny|temporary|temp\b|prn|per diem|"
                        r"veterinar\w*|occupational therapy|cota|physical therapy assistant|freelance|ai trainer|field service|"
                        r"(?<!associate account )(?<!inside )sales associate|retail associate|store associate|associate,? [a-z ]*at [A-Z]?)\b", re.I)
# Above entry level even with no years given: banking and investing "Associate" (the rung after analyst), and
# account executive titles for bigger or harder books of business. Shown as a stretch, not as entry.
ABOVE_ENTRY = re.compile(r"\b(enterprise|expansion|strategic|mid[- ]market|major|key|named|founding|global|senior|commercial) account executive|"
                         r"account executive\W+(\w+\W+)?(enterprise|expansion|strategic|mid[- ]market|major|key|named|global|commercial)\b|"
                         r"^(investment banking|private equity|m&a|equity research|leveraged finance|restructuring|corporate development) associate\b|"
                         r"\bassociate,? (investment banking|private equity|m&a|leveraged finance|restructuring)\b", re.I)

TERM = re.compile(r"\b(summer|fall|autumn|winter|spring)\s*(?:'|20)?(\d{2})\b|\b(20\d\d)\s+(summer|fall|winter|spring)\b|"
                  r"\b(q[1-4])\s*20(\d\d)\b|\boff-?cycle\b", re.I)
CLASS = re.compile(r"class of (20\d\d)|(20\d\d) (graduates?|grads?)|graduating (?:in )?(20\d\d)|\((20\d\d) start\)|"
                   r"(20\d\d) (start|full[- ]time|analyst|associate)", re.I)

US_STATES = ("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK "
             "OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC").split()
US_NAMES = ["alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware",
            "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana",
            "maine", "maryland", "massachusetts", "michigan", "minnesota", "mississippi", "missouri", "montana",
            "nebraska", "nevada", "new hampshire", "new jersey", "new mexico", "new york", "north carolina",
            "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina",
            "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington", "west virginia",
            "wisconsin", "wyoming"]
US_CITIES = ("san francisco|new york|nyc|seattle|los angeles|chicago|boston|austin|denver|atlanta|miami|dallas|houston|"
             "palo alto|menlo park|mountain view|san jose|sunnyvale|redwood city|san mateo|oakland|berkeley|santa clara|"
             "cupertino|south san francisco|bay area|silicon valley|portland|san diego|washington,? d\\.?c|arlington|mclean|"
             "reston|charlotte|philadelphia|pittsburgh|minneapolis|detroit|phoenix|salt lake|nashville|raleigh|columbus|"
             "st\\.? louis|kansas city|greenwich|stamford|jersey city|hoboken|irvine|santa monica|culver city|boulder|"
             "baltimore|tampa|orlando|las vegas|sacramento|beaverton|eugene|bellevue|redmond|kirkland")
US_RX = re.compile(r"united states|\busa\b|\bu\.s\.?\b|\bus\b(?!-)|north america|remote[ ,-]*(us|usa|united states)|\b("
                   + "|".join(US_NAMES) + r")\b|" + US_CITIES, re.I)
US_STATE_RX = re.compile(r"(?:,|-)\s*(" + "|".join(US_STATES) + r")\b(?![a-z])")  # case-sensitive: CA yes, ca no
COUNTRY_CODE_RX = re.compile(r",\s*([a-z]{2})\s*$")  # SmartRecruiters ends with a lowercase country code
NON_US_RX = re.compile(r"london|united kingdom|\buk\b|england|ireland|dublin|paris|france|berlin|munich|frankfurt|germany|"
                       r"amsterdam|netherlands|zurich|geneva|switzerland|madrid|spain|milan|italy|stockholm|sweden|"
                       r"copenhagen|denmark|oslo|norway|warsaw|poland|krak[oó]w|prague|vienna|lisbon|portugal|brussels|"
                       r"luxembourg|tel aviv|israel|dubai|abu dhabi|uae|riyadh|saudi|singapore|hong kong|tokyo|japan|"
                       r"seoul|korea|shanghai|beijing|china|taipei|taiwan|sydney|melbourne|australia|auckland|new zealand|"
                       r"bangalore|bengaluru|mumbai|hyderabad|pune|chennai|gurgaon|gurugram|delhi|noida|india|manila|"
                       r"philippines|jakarta|indonesia|kuala lumpur|malaysia|bangkok|vietnam|toronto|vancouver|montreal|"
                       r"canada|ontario|mexico|cdmx|guadalajara|s[aã]o paulo|brazil|buenos aires|argentina|bogot[aá]|"
                       r"colombia|santiago|chile|lima|peru|johannesburg|cape town|south africa|lagos|nigeria|nairobi|kenya|"
                       r"emea|apac|latam|europe|budapest|bucharest|romania|athens|greece|thessaloniki|istanbul|turkey|"
                       r"cairo|egypt|belgrade|serbia|sofia|bulgaria|tallinn|riga|vilnius|kyiv|ukraine|zagreb|belfast|"
                       r"edinburgh|glasgow|manchester|birmingham|basildon|yateley|neuilly|qu[eé]bec|casablanca|morocco|makati|taguig|"
                       r"ho chi minh|hanoi|rome|basel|rotterdam|canary wharf|knutsford|northampton|penzberg|"
                       r"petaling jaya|putrajaya|yogyakarta|rayong|thailand|sant cugat|schwalbach|aveiro|braga|"
                       r"cluj|timi[sș]oara|salzburg|austria|bratislava|slovakia|hungary|czech|finland|helsinki|"
                       r"\bthe hague|eindhoven|utrecht|hamburg|cologne|k[oö]ln|d[uü]sseldorf|stuttgart|lyon|"
                       r"barcelona|valencia|porto|krakow|wroc[lł]aw|gda[nń]sk|pozna[nń]|shenzhen|guangzhou|"
                       r"suzhou|chengdu|hyderabad|kolkata|ahmedabad|coimbatore|cebu|davao|hcmc|da nang|"
                       r"karachi|lahore|pakistan|dhaka|bangladesh|colombo|sri lanka|doha|qatar|kuwait|bahrain|"
                       r"\bmanama|amman|jordan|beirut|lebanon|tunis|algiers|accra|ghana|kampala|kigali|"
                       r"montevideo|uruguay|san jos[eé],? costa rica|costa rica|panama|guatemala|puerto rico", re.I)


MULTI_LOC = re.compile(r"^\d+ locations?$", re.I)


def region_of(loc, url="", title=""):
    loc = loc or ""
    if title and NON_US_RX.search(title) and not US_RX.search(title):
        return "Non-US"
    if re.match(r"^\d+ locations?$", loc.strip(), re.I) or not loc.strip():
        m = re.search(r"/job/([^/]+)/", url or "")  # Workday puts the main location in the link
        if m:
            loc = m.group(1).replace("-", " ")
            if re.search(r"\bUSA$", loc):
                return "US"
    cc = COUNTRY_CODE_RX.search(loc)
    if cc:
        return "US" if cc.group(1) == "us" else "Non-US"
    us = bool(US_RX.search(loc) or US_STATE_RX.search(loc))
    non = bool(NON_US_RX.search(loc))
    if us and not non:
        return "US"
    if non and not us:
        return "Non-US"
    if us and non:
        return "US + Non-US"
    if re.search(r"remote|anywhere|distributed", loc, re.I):
        return "Remote"
    return ""


DEGREE = [("MBA", re.compile(r"\bmba\b|summer associate(?!.*\b(undergrad|analyst|bachelor))", re.I)),
          ("PhD", re.compile(r"\bph\.?d\b|doctoral|postdoc", re.I)),
          ("Masters", re.compile(r"\bmaster'?s\b|\bms (student|intern)|graduate student", re.I)),
          ("High school", re.compile(r"high school", re.I))]


def degree_of(title):
    for name, rx in DEGREE:
        if rx.search(title or ""):
            return name
    return ""


ADR = re.compile(r"\badr\b", re.I)
ADR_NOT_SALES = re.compile(r"engineer|security|detection|response|architect|developer|analyst", re.I)
is_adr = lambda t: bool(ADR.search(t or "")) and not ADR_NOT_SALES.search(t or "")


def level_of(title):
    t = title or ""
    # "Sr. Placement Executive" isn't a placement-year intern: words like that only count with no senior title
    if INTERN.search(t) and (re.search(r"\bintern", t, re.I) or not re.search(r"\b(senior|sr\.?|director|vp|vice president|head of|principal|executive|manager)\b", t, re.I)):
        return "intern"
    # An explicit "New Grad" or "Early Career" label wins over a "II" or similar in the same title
    if NEWGRAD.search(t) and not re.search(r"\b(senior|sr\.?|director|vp|vice president|head of|principal|staff)\b", t, re.I):
        return "new_grad"
    if SENIOR.search(t) and not SENIOR_OK.search(t):
        return ""
    if NEWGRAD.search(t):
        return "new_grad"
    if ENTRY.search(t) or is_adr(t):
        return "entry"
    return ""


def term_of(title):
    m = TERM.search(title or "")
    if not m:
        return ""
    if m.group(1):
        return f"{m.group(1).title()} 20{m.group(2)}"
    if m.group(3):
        return f"{m.group(4).title()} {m.group(3)}"
    if m.group(5):
        return f"{m.group(5).upper()} 20{m.group(6)}"
    return "Off-cycle"


GRAD_ONLY = re.compile(r"class of (20\d\d)|(20\d\d) (graduates?|grads?)|graduating (?:in )?(20\d\d)", re.I)


def class_of(title, level=""):
    m = (GRAD_ONLY if level == "intern" else CLASS).search(title or "")
    if not m:
        return ""
    year = next(g for g in m.groups() if g and g.isdigit())
    return year


def paths_of(title, dept, company_paths):
    found = []
    # Clerical titles take their field from the title alone: a "Billing Clerk" in an M&A department isn't banking
    clerical = re.search(r"\b(clerk|receptionist|administrative|admin assistant|front desk|data entry|mailroom|courier|file clerk)\b", title or "", re.I)
    # A title that names its own kind of work ("Designer", "Salesforce Administrator", "CPU intern") keeps it:
    # the department only fills in for titles like "Analyst" or "Associate" that say nothing on their own
    own_work = re.search(r"\b(engineer\w*|developer|designer|administrator|scientist|technician|architect|cpu|asic|firmware|"
                         r"nurse|pharmac\w*|teacher|counsel|attorney|recruit\w*|accountant|designer|writer|editor|chef|driver)\b", title or "", re.I)
    for text in ((title or "",) if clerical or own_work else (title or "", dept or "")):
        for pid, rx in COMPILED:
            if pid not in found and rx.search(text):
                found.append(pid)
        if found:
            break  # the title is the better signal; use the department only when the title says nothing
    # "Manufacturing Engineering Rotational Program" is an engineering job that rotates, not a business rotational
    # program: it keeps its engineering path and leaves the business one
    if "rotational_program" in found and re.search(r"\bengineer\w*|\b(materials|mechanical|electrical|chemical|software|manufacturing|process|quality|field service|it|technology|technical|nursing|clinical|pharmacy|data science)\b(?! (finance|sales))", title or "", re.I) \
            and not re.search(r"\b(finance|financial|business|commercial|sales|marketing|strategy|operations|leadership|management|hr|human resources|supply chain|accounting)\b", title or "", re.I):
        found.remove("rotational_program")
    if "fpa" in found and set(found) & {"ib", "restructuring", "valuation_advisory", "corp_dev", "strat_fin"}:
        found.remove("fpa")  # "Financial Analyst" at a bank is a banking title, not FP&A
    if "architecture" in found and TECH_ARCH.search(title or ""):
        found.remove("architecture")  # "Solutions Architect" is a tech job, not a building
    if "quant" in found and re.search(r"pharmac|biolog|clinical|chemi|genom|biostat|imaging", title or "", re.I):
        found.remove("quant")  # "Quantitative Pharmacology" is science, not trading
    if "mgmt_consulting" in found and NOT_MC.search(title or "") and not re.search(r"management|strategy|strategic", title or "", re.I):
        found.remove("mgmt_consulting")
    # A sales development rep selling to banks is a sales job: "Business Development Representative - Banking & Wealth"
    if re.search(r"business development rep|sales development|\b(sdr|bdr)\b|account executive", title or "", re.I):
        found = [f for f in found if f not in ("wealth_mgmt", "commercial_banking", "ib", "asset_mgmt", "pe")] or found
    if is_adr(title) and "sales_dev" not in found:
        found.insert(0, "sales_dev")
    if "eng_other" in found and len(found) > 1:
        found = [f for f in found if f != "eng_other"]  # a specific field beats the catch-all
    if not found and GENERIC.match(title or "") and company_paths:
        found = [p.strip() for p in company_paths.split(",")][:2]
    return found[:3]


def reach_of(level, title, degree, years, paths=""):
    """How gettable a role is straight out of school.
    student: built for students (intern / new grad / program) and asks 0-1 years or says nothing
    open:    no student label, but asks 0-1 years
    stretch: asks 2-3 years
    reach:   asks 4+ years, or wants an MBA / PhD
    ""       not a student-range role at all"""
    if degree in ("MBA", "PhD"):
        return "reach" if level else ""
    if level:
        if years is None:
            return "stretch" if LEVEL_TWO.search(title or "") else "student"
        if years <= 1:
            return "student"
        return "stretch" if years <= 3 else "reach"
    if SENIOR.search(title or "") and not SENIOR_OK.search(title or ""):
        return ""
    if years is None:
        # Years not stated: a usual entry title in a real career path is shown, marked "experience not stated"
        if paths and ENTRY_TYPE.search(title or "") and not NOT_CAREER.search(title or ""):
            return "stretch" if LEVEL_TWO.search(title or "") or ABOVE_ENTRY.search(title or "") else "open"
        return ""
    if NOT_CAREER.search(title or ""):
        return ""
    if years <= 1:
        return "open"
    return "stretch" if years <= 3 else ""


def main():
    exp_path = os.path.join(DATA, "experience.csv")
    exp = {}
    if os.path.exists(exp_path):
        with open(exp_path, newline="", encoding="utf-8") as f:
            exp = {r["key"]: r for r in csv.DictReader(f)}
    with open(os.path.join(DATA, "feeds.csv"), newline="", encoding="utf-8") as f:
        company_paths = {r["company"]: r["path_ids"] for r in csv.DictReader(f)}
    from jobstore import read_jobs
    rows = [r for r in read_jobs() if not r["closed_on"]]

    # Many postings share a title (the same role in 40 cities), so each distinct title is worked out once.
    # This took tagging from about 5 minutes to well under 1.
    from functools import lru_cache
    p_of, d_of, l_of, t_of, c_of = (lru_cache(maxsize=None)(f) for f in (paths_of, degree_of, level_of, term_of, class_of))
    r_of = lru_cache(maxsize=None)(region_of)
    tags, student = [], []
    # Postings that haven't changed since last run keep last run's tags. Each row carries a short fingerprint of
    # everything its tags come from; a changed title, location, department or rule file means it's tagged again.
    import hashlib
    rules = hashlib.md5(open(__file__, "rb").read() + json.dumps(company_paths, sort_keys=True).encode()).hexdigest()[:6]
    prev = {}
    tp = os.path.join(DATA, "tags.csv")
    if os.path.exists(tp):
        with open(tp, newline="", encoding="utf-8") as f:
            prev = {t["key"]: t for t in csv.DictReader(f) if t.get("sig")}
    reused = 0
    for r in rows:
        e = exp.get(r["key"])
        sig = hashlib.md5(f'{rules}|{r["title"]}|{r["department"]}|{r["location"]}|{r["company"]}|{r["url"] if not (r["location"] or "").strip() or MULTI_LOC.match(r["location"].strip()) else ""}|{e["years"] if e else ""}'.encode()).hexdigest()[:10]
        old = prev.get(r["key"])
        if old and old["sig"] == sig:
            tags.append(old)
            reused += 1
            if old["level"]:
                student.append({**{k: r[k] for k in ("company", "title", "location", "first_seen", "posted", "url")}, **old})
            continue
        t = {"key": r["key"], "sig": sig,
             "paths": ", ".join(p_of(r["title"], r["department"], company_paths.get(r["company"], ""))),
             # the link only matters when the location is blank or "3 locations"
             "region": r_of(r["location"], r["url"] if not (r["location"] or "").strip() or MULTI_LOC.match(r["location"].strip()) else "", r["title"]),
             "degree": d_of(r["title"]),
             "level": l_of(r["title"]) or fed_level(r["department"]),
             "term": t_of(r["title"]),
             "class_year": c_of(r["title"], l_of(r["title"]) or fed_level(r["department"]))}
        t["years"] = e["years"] if e else ""
        t["reach"] = reach_of(t["level"], r["title"], t["degree"], int(e["years"]) if e else None, t["paths"])
        tags.append(t)
        if t["level"]:
            student.append({**{k: r[k] for k in ("company", "title", "location", "first_seen", "posted", "url")}, **t})

    with open(os.path.join(DATA, "tags.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["key", "paths", "region", "level", "degree", "term", "class_year", "years", "reach", "sig"])
        w.writeheader()
        w.writerows(sorted(tags, key=lambda t: t["key"]))

    order = {"US": 0, "US + Non-US": 1, "Remote": 2, "": 3, "Non-US": 4}
    student.sort(key=lambda s: (order.get(s["region"], 3), s["first_seen"] or ""), reverse=False)
    student.sort(key=lambda s: s["first_seen"] or "", reverse=True)
    student.sort(key=lambda s: order.get(s["region"], 3))
    cols = ["company", "title", "level", "degree", "paths", "region", "term", "class_year", "location", "first_seen", "posted", "url"]
    with open(os.path.join(DATA, "student_jobs.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(student)

    tagged = sum(1 for t in tags if t["paths"])
    us = sum(1 for s in student if s["region"] in ("US", "US + Non-US", "Remote"))
    ug = sum(1 for s in student if s["region"] in ("US", "US + Non-US", "Remote") and not s["degree"]
             and "eng_other" not in s["paths"] and "software_eng" not in s["paths"])
    from collections import Counter
    reach = Counter(t["reach"] for t in tags if t["reach"] and t["paths"] and t["region"] in ("US", "US + Non-US", "Remote"))
    print("US roles by reach level:", dict(reach))
    print(f"reused last run's tags for {reused:,} unchanged postings, tagged {len(tags) - reused:,}")
    print(f"open postings {len(tags)}, with a path {tagged} ({tagged * 100 // max(len(tags), 1)}%), "
          f"student roles {len(student)}, US or remote {us}, US undergrad business-side {ug}")


if __name__ == "__main__":
    main()
