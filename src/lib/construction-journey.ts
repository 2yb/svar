export type ConstructionStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "needs_check"
  | "paused"
  | "not_applicable";

export type VerificationStatus = "unverified" | "pending" | "verified";

export type ProgressUpdate = {
  id: string;
  updateDate: string;
  quantityCompleted: number | null;
  status: ConstructionStatus;
  description: string;
  reportedBy: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
};

export type ConstructionActivity = {
  id: string;
  nameHi: string;
  nameEn: string;
  explanationHi: string;
  explanationEn: string;
  whyHi: string;
  whyEn: string;
  importance: "normal" | "critical";
  status: ConstructionStatus;
  notApplicableReason: string;
  unit: string | null;
  plannedQuantity: number | null;
  completedQuantity: number | null;
  weight: number | null;
  plannedStartDate: string | null;
  actualStartDate: string | null;
  plannedEndDate: string | null;
  actualEndDate: string | null;
  responsiblePerson: string;
  relatedExpenseIds: string[];
  relatedMaterialIds: string[];
  photoIds: string[];
  notes: string;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  updates: ProgressUpdate[];
  quantityRevisionReason: string | null;
};

export type ConstructionStage = {
  id: string;
  templateId: string | null;
  nameHi: string;
  nameEn: string;
  descriptionHi: string;
  descriptionEn: string;
  whyHi: string;
  whyEn: string;
  sequence: number;
  status: ConstructionStatus;
  notApplicableReason: string;
  weight: number | null;
  isApplicable: boolean;
  plannedStartDate: string | null;
  actualStartDate: string | null;
  plannedEndDate: string | null;
  actualEndDate: string | null;
  familyQuestionsHi: string[];
  familyQuestionsEn: string[];
  engineerCheckRequired: boolean;
  activities: ConstructionActivity[];
};

type ActivityTemplate = {
  id: string;
  nameHi: string;
  nameEn: string;
  explanationHi?: string;
  explanationEn?: string;
  importance?: ConstructionActivity["importance"];
};

type StageTemplate = Omit<
  ConstructionStage,
  | "id"
  | "templateId"
  | "status"
  | "notApplicableReason"
  | "weight"
  | "isApplicable"
  | "plannedStartDate"
  | "actualStartDate"
  | "plannedEndDate"
  | "actualEndDate"
  | "activities"
> & {
  id: string;
  activities: ActivityTemplate[];
};

const stages: StageTemplate[] = [
  {
    id: "planning",
    nameHi: "योजना और जगह की तैयारी",
    nameEn: "Planning and site preparation",
    descriptionHi: "इस चरण में घर का नक्शा, नाप और जमीन की तैयारी की जाती है।",
    descriptionEn: "The house plan, measurements and site preparation are coordinated.",
    whyHi: "साफ योजना से परिवार, ठेकेदार और इंजीनियर को काम का क्रम समझने में मदद मिलती है।",
    whyEn: "A clear plan helps the family, contractor and engineer agree on the work sequence.",
    sequence: 1,
    familyQuestionsHi: [
      "क्या घर का आखिरी नक्शा मंजूर है?",
      "क्या ढांचे के नक्शे मिल गए हैं?",
      "क्या इंजीनियर ने जमीन पर नाप की जगह पक्की की है?",
    ],
    familyQuestionsEn: [
      "Is the final plan approved?",
      "Are the structural drawings available?",
      "Has the engineer confirmed the site layout?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "site-measurement", nameHi: "जगह की नाप", nameEn: "Site measurement" },
      { id: "site-inspection", nameHi: "जगह की जांच", nameEn: "Site inspection" },
      { id: "soil-investigation", nameHi: "मिट्टी की जांच, अगर जरूरी हो", nameEn: "Soil investigation, if required" },
      { id: "architectural-drawings", nameHi: "घर का नक्शा", nameEn: "Architectural drawings" },
      { id: "structural-drawings", nameHi: "ढांचे का नक्शा", nameEn: "Structural drawings", importance: "critical" },
      { id: "permissions", nameHi: "जरूरी इजाजत और कागजात", nameEn: "Permissions and documents, where applicable" },
      { id: "site-clearing", nameHi: "जगह साफ करना", nameEn: "Site clearing" },
      { id: "layout-marking", nameHi: "जमीन पर नक्शे की जगह बनाना", nameEn: "Layout marking", importance: "critical" },
    ],
  },
  {
    id: "foundation",
    nameHi: "नींव और खुदाई",
    nameEn: "Foundation and excavation",
    descriptionHi: "नींव घर का आधार होती है। घर का ढांचा इसी पर टिकता है।",
    descriptionEn: "The foundation is the base that supports the house structure.",
    whyHi: "इस चरण का काम मंजूर नक्शे और इंजीनियर की देखरेख के अनुसार होना चाहिए।",
    whyEn: "This work must follow the approved drawings and the engineer's direction.",
    sequence: 2,
    familyQuestionsHi: [
      "क्या इंजीनियर ने खुदाई की जगह देखी है?",
      "क्या नींव का काम नक्शे के अनुसार है?",
      "क्या कंक्रीट डालने से पहले सरिये की जांच हुई है?",
      "क्या कंक्रीट के बाद पानी देने का इंतजाम है?",
    ],
    familyQuestionsEn: [
      "Has the engineer inspected the excavation?",
      "Does the foundation work follow the drawings?",
      "Was the steel checked before concrete was poured?",
      "Has concrete curing been arranged?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "excavation", nameHi: "नींव की खुदाई", nameEn: "Excavation", importance: "critical" },
      { id: "foundation-preparation", nameHi: "नींव की जगह तैयार करना", nameEn: "Foundation preparation" },
      { id: "pcc", nameHi: "PCC की परत (नीचे की सादी कंक्रीट)", nameEn: "PCC layer (plain concrete base)", explanationHi: "PCC नींव के नीचे डाली जाने वाली सादी कंक्रीट की परत है, अगर नक्शे में दी गई हो।", explanationEn: "PCC is a plain concrete base layer below the foundation, when shown in the drawings.", importance: "critical" },
      { id: "footing-reinforcement", nameHi: "फुटिंग में सरिया लगाना", nameEn: "Footing reinforcement", importance: "critical" },
      { id: "footing-shuttering", nameHi: "फुटिंग का सांचा लगाना", nameEn: "Footing formwork", importance: "critical" },
      { id: "footing-concrete", nameHi: "फुटिंग में कंक्रीट डालना", nameEn: "Footing concrete", importance: "critical" },
      { id: "foundation-columns", nameHi: "नींव के पिलर", nameEn: "Foundation columns", importance: "critical" },
      { id: "foundation-masonry", nameHi: "नींव की ईंट-चिनाई, अगर नक्शे में हो", nameEn: "Foundation masonry, if specified" },
      { id: "backfilling", nameHi: "खुदी जगह वापस भरना", nameEn: "Backfilling" },
      { id: "foundation-curing", nameHi: "कंक्रीट को समय पर पानी देना", nameEn: "Curing as specified" },
    ],
  },
  {
    id: "plinth",
    nameHi: "प्लिंथ और जमीन के पास का बेस",
    nameEn: "Plinth and ground-level preparation",
    descriptionHi: "नींव के ऊपर घर का बेस बनता है और नमी से बचाव की व्यवस्था होती है।",
    descriptionEn: "The base above the foundation is prepared, with damp protection where specified.",
    whyHi: "सही बेस और नमी से बचाव आगे की दीवारों और फर्श की तैयारी में मदद करते हैं।",
    whyEn: "The base and damp protection help prepare for walls and floor work.",
    sequence: 3,
    familyQuestionsHi: [
      "क्या प्लिंथ का तरीका इंजीनियर ने नक्शे के अनुसार बताया है?",
      "क्या पाइप और दूसरी सेवाओं की जगह पहले तय की गई है?",
    ],
    familyQuestionsEn: [
      "Has the engineer confirmed the plinth work against the drawings?",
      "Were pipe routes and other service provisions planned first?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "plinth-beams", nameHi: "प्लिंथ बीम, जहां नक्शे में हो", nameEn: "Plinth beams, where specified", importance: "critical" },
      { id: "plinth-backfill", nameHi: "बेस के अंदर मिट्टी भरना", nameEn: "Backfilling" },
      { id: "compaction", nameHi: "भरी मिट्टी को ठीक से जमाना", nameEn: "Compaction" },
      { id: "dpc", nameHi: "DPC की नमी-रोक परत, जहां नक्शे में हो", nameEn: "DPC damp-proof layer, where specified", explanationHi: "DPC एक बचाव की परत है जो दीवारों में जमीन की नमी ऊपर चढ़ने से रोकने में मदद करती है।", explanationEn: "DPC is a protective layer that helps stop moisture rising from the ground into walls." },
      { id: "ground-floor-base", nameHi: "भूतल के फर्श का बेस", nameEn: "Ground-floor base preparation" },
      { id: "underground-services", nameHi: "जमीन के नीचे पाइप की जगह", nameEn: "Underground service provisions" },
    ],
  },
  {
    id: "frame",
    nameHi: "पिलर, बीम और छत का ढांचा",
    nameEn: "Structural frame",
    descriptionHi: "पिलर, बीम और छत मिलकर घर का मजबूत ढांचा बनाते हैं।",
    descriptionEn: "Columns, beams and slabs form the house's structural frame.",
    whyHi: "ढांचे के काम में मंजूर नक्शे और इंजीनियर की जांच जरूरी है।",
    whyEn: "Structural work must follow the approved drawings and engineer inspections.",
    sequence: 4,
    familyQuestionsHi: [
      "क्या कंक्रीट से पहले इंजीनियर ने जांच की?",
      "क्या ढांचे का काम मंजूर नक्शे के अनुसार है?",
      "क्या ढलाई के बाद पानी देने की योजना है?",
    ],
    familyQuestionsEn: [
      "Did the engineer inspect before concrete work?",
      "Does the frame follow the approved drawings?",
      "Is there a plan for curing after concrete work?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "ground-columns", nameHi: "भूतल के पिलर", nameEn: "Ground-floor columns", importance: "critical" },
      { id: "ground-beams", nameHi: "भूतल की बीम", nameEn: "Ground-floor beams", importance: "critical" },
      { id: "slab-formwork", nameHi: "छत का सांचा", nameEn: "Slab formwork", importance: "critical" },
      { id: "slab-reinforcement", nameHi: "छत में सरिया लगाना", nameEn: "Slab reinforcement", importance: "critical" },
      { id: "engineer-inspection", nameHi: "कंक्रीट से पहले इंजीनियर की जांच", nameEn: "Engineer inspection before concrete", importance: "critical" },
      { id: "concrete-pouring", nameHi: "छत में कंक्रीट डालना", nameEn: "Concrete pouring", importance: "critical" },
      { id: "curing", nameHi: "कंक्रीट को समय पर पानी देना", nameEn: "Curing as specified" },
      { id: "staircase-structure", nameHi: "सीढ़ी का ढांचा", nameEn: "Staircase structure", importance: "critical" },
      { id: "first-floor-columns", nameHi: "पहली मंजिल के पिलर", nameEn: "First-floor columns", importance: "critical" },
      { id: "first-floor-beams", nameHi: "पहली मंजिल की बीम", nameEn: "First-floor beams", importance: "critical" },
      { id: "first-floor-slab", nameHi: "पहली मंजिल की छत", nameEn: "First-floor slab", importance: "critical" },
    ],
  },
  {
    id: "walls",
    nameHi: "ईंट का काम और दीवारें",
    nameEn: "Brickwork and walls",
    descriptionHi: "इस चरण में कमरों की दीवारें बनती हैं और घर का आकार दिखने लगता है।",
    descriptionEn: "Room walls are built and the shape of the home becomes visible.",
    whyHi: "दरवाजे, खिड़कियों और कमरे की जगह नक्शे से मिलाकर देखना आसान होता है।",
    whyEn: "This is a good time to compare room, door and window positions with the plans.",
    sequence: 5,
    familyQuestionsHi: [
      "क्या कमरों और दरवाजों की जगह नक्शे से मिलती है?",
      "क्या दीवारों के सूखने और पानी देने का ध्यान रखा जा रहा है?",
    ],
    familyQuestionsEn: [
      "Do room and doorway positions match the plan?",
      "Is the required curing and drying being followed?",
    ],
    engineerCheckRequired: false,
    activities: [
      { id: "external-walls", nameHi: "बाहरी दीवारें", nameEn: "External walls" },
      { id: "internal-walls", nameHi: "कमरों के बीच की दीवारें", nameEn: "Internal partition walls" },
      { id: "openings", nameHi: "दरवाजे और खिड़कियों की जगह", nameEn: "Door and window openings" },
      { id: "lintels", nameHi: "दरवाजे-खिड़की के ऊपर का सहारा", nameEn: "Lintels above openings" },
      { id: "wall-completion", nameHi: "दीवारों का काम पूरा करना", nameEn: "Wall completion" },
      { id: "wall-curing", nameHi: "दीवारों को जरूरत के अनुसार पानी देना", nameEn: "Wall curing as needed" },
    ],
  },
  {
    id: "services",
    nameHi: "पानी और बिजली की अंदरूनी लाइन",
    nameEn: "Plumbing and electrical rough-in",
    descriptionHi: "दीवारों के अंदर पानी और बिजली की पाइप की व्यवस्था की जाती है।",
    descriptionEn: "Water and electrical routes are placed inside walls before they are closed.",
    whyHi: "दीवार बंद करने से पहले पाइप और बिजली की व्यवस्था की जांच करने में मदद मिलती है।",
    whyEn: "The routes can be checked before walls are closed.",
    sequence: 6,
    familyQuestionsHi: [
      "क्या पाइप और बिजली के बिंदु परिवार की जरूरत के अनुसार हैं?",
      "क्या दीवार बंद करने से पहले जांच हुई?",
    ],
    familyQuestionsEn: [
      "Do the pipe and electrical points match the family's needs?",
      "Were they checked before the walls were closed?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "water-routing", nameHi: "पानी की पाइप का रास्ता", nameEn: "Water supply pipe routing" },
      { id: "drain-routing", nameHi: "गंदे पानी की पाइप का रास्ता", nameEn: "Drainage routing" },
      { id: "electrical-conduit", nameHi: "बिजली की पाइप", nameEn: "Electrical conduit" },
      { id: "switch-boxes", nameHi: "स्विच बोर्ड के डिब्बे", nameEn: "Switch box installation" },
      { id: "distribution", nameHi: "बिजली की सप्लाई की जगह", nameEn: "Electrical distribution provisions" },
      { id: "service-testing", nameHi: "दीवार बंद करने से पहले जांच", nameEn: "Testing before closing walls", importance: "critical" },
    ],
  },
  {
    id: "plaster-waterproofing",
    nameHi: "प्लास्टर और पानी से बचाव",
    nameEn: "Plastering and waterproofing",
    descriptionHi: "दीवारों को समतल किया जाता है और जरूरत की जगह पानी से बचाव किया जाता है।",
    descriptionEn: "Walls are smoothed, with water protection in areas where it is specified.",
    whyHi: "सतह की तैयारी और पानी की जांच से आगे की फिनिशिंग में मदद मिलती है।",
    whyEn: "Surface preparation and water checks help prepare for finishing.",
    sequence: 7,
    familyQuestionsHi: [
      "क्या बाथरूम और छत में पानी रोकने का तरीका नक्शे/इंजीनियर के अनुसार है?",
      "क्या टाइल लगाने से पहले जरूरी जांच हुई?",
    ],
    familyQuestionsEn: [
      "Does bathroom and terrace protection follow the engineer's instructions?",
      "Were required checks done before tiling?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "internal-plaster", nameHi: "कमरों के अंदर प्लास्टर", nameEn: "Internal plaster" },
      { id: "external-plaster", nameHi: "बाहर की दीवारों पर प्लास्टर", nameEn: "External plaster" },
      { id: "bathroom-waterproofing", nameHi: "बाथरूम में पानी से बचाव", nameEn: "Bathroom waterproofing", importance: "critical" },
      { id: "terrace-waterproofing", nameHi: "छत पर पानी से बचाव", nameEn: "Terrace waterproofing", importance: "critical" },
      { id: "water-testing", nameHi: "जरूरत के अनुसार पानी की जांच", nameEn: "Water testing where specified" },
      { id: "surface-preparation", nameHi: "फिनिशिंग से पहले सतह तैयार करना", nameEn: "Surface preparation" },
    ],
  },
  {
    id: "flooring",
    nameHi: "फर्श और फिनिशिंग की तैयारी",
    nameEn: "Flooring and finishing preparation",
    descriptionHi: "फर्श और दीवारों की आगे की सजावट के लिए तैयारी होती है।",
    descriptionEn: "Floors and walls are prepared for their finish.",
    whyHi: "कमरों और सीढ़ियों की सतह तैयार होती है ताकि आगे का काम ठीक से हो सके।",
    whyEn: "Room and stair surfaces are prepared for the following work.",
    sequence: 8,
    familyQuestionsHi: [
      "क्या टाइल का नमूना और जगह परिवार ने तय की है?",
      "क्या टाइल लगाने से पहले सतह तैयार है?",
    ],
    familyQuestionsEn: [
      "Has the family chosen the tile style and layout?",
      "Is the surface ready before tiles are laid?",
    ],
    engineerCheckRequired: false,
    activities: [
      { id: "floor-base", nameHi: "फर्श का बेस तैयार करना", nameEn: "Floor base preparation" },
      { id: "floor-tiles", nameHi: "कमरों में फर्श की टाइल", nameEn: "Floor tiles" },
      { id: "bathroom-tiles", nameHi: "बाथरूम की टाइल", nameEn: "Bathroom tiles" },
      { id: "stair-finish", nameHi: "सीढ़ी की फिनिशिंग", nameEn: "Staircase finishing" },
      { id: "kitchen-platform", nameHi: "रसोई का प्लेटफॉर्म", nameEn: "Kitchen platform" },
      { id: "putty-preparation", nameHi: "पेंट से पहले दीवार की तैयारी", nameEn: "Wall putty preparation" },
    ],
  },
  {
    id: "doors-fixtures",
    nameHi: "दरवाजे, खिड़कियां और फिटिंग",
    nameEn: "Doors, windows and fixtures",
    descriptionHi: "घर में दरवाजे, खिड़कियां और जरूरी फिटिंग लगाई जाती हैं।",
    descriptionEn: "Doors, windows and important fixtures are installed.",
    whyHi: "इस चरण में परिवार खोलने-बंद करने और फिटिंग की काम करने की जांच कर सकता है।",
    whyEn: "The family can check that doors, windows and fixtures work as expected.",
    sequence: 9,
    familyQuestionsHi: [
      "क्या दरवाजे और खिड़कियां ठीक से खुल-बंद होती हैं?",
      "क्या जरूरी फिटिंग की सूची पूरी है?",
    ],
    familyQuestionsEn: [
      "Do doors and windows open and close properly?",
      "Are the required fixtures accounted for?",
    ],
    engineerCheckRequired: false,
    activities: [
      { id: "door-frames", nameHi: "दरवाजे के फ्रेम", nameEn: "Door frames" },
      { id: "doors", nameHi: "दरवाजे", nameEn: "Doors" },
      { id: "windows", nameHi: "खिड़कियां", nameEn: "Windows" },
      { id: "grills", nameHi: "खिड़की की ग्रिल", nameEn: "Window grills" },
      { id: "railings", nameHi: "रेलिंग", nameEn: "Railings" },
      { id: "sanitary-fixtures", nameHi: "बाथरूम की फिटिंग", nameEn: "Sanitary fixtures" },
      { id: "electrical-fittings", nameHi: "बिजली की फिटिंग", nameEn: "Electrical fittings" },
      { id: "switches-sockets", nameHi: "स्विच और सॉकेट", nameEn: "Switches and sockets" },
    ],
  },
  {
    id: "painting",
    nameHi: "पेंट और आखिरी फिनिशिंग",
    nameEn: "Painting and final finishing",
    descriptionHi: "दीवारों पर रंग और घर की आखिरी फिनिशिंग होती है।",
    descriptionEn: "Walls are painted and final finishing work is done.",
    whyHi: "सफाई और अंतिम जांच से घर को इस्तेमाल के लिए तैयार करने में मदद मिलती है।",
    whyEn: "Cleaning and final checks help prepare the home for use.",
    sequence: 10,
    familyQuestionsHi: [
      "क्या परिवार ने रंग और फिनिशिंग तय कर ली है?",
      "क्या आखिरी फिटिंग और सफाई बाकी है?",
    ],
    familyQuestionsEn: [
      "Has the family chosen colours and finishes?",
      "Are any final fixtures or cleaning still pending?",
    ],
    engineerCheckRequired: false,
    activities: [
      { id: "primer", nameHi: "पेंट से पहले प्राइमर", nameEn: "Primer" },
      { id: "interior-paint", nameHi: "कमरों के अंदर पेंट", nameEn: "Internal painting" },
      { id: "exterior-paint", nameHi: "बाहर की दीवारों पर पेंट", nameEn: "External painting" },
      { id: "final-fixtures", nameHi: "आखिरी फिटिंग", nameEn: "Final fixtures" },
      { id: "kitchen-finish", nameHi: "रसोई की फिनिशिंग", nameEn: "Kitchen finishing" },
      { id: "cleaning", nameHi: "घर की सफाई", nameEn: "Cleaning" },
    ],
  },
  {
    id: "external-works",
    nameHi: "घर के बाहर का काम",
    nameEn: "External works",
    descriptionHi: "घर के बाहर पानी निकासी, रास्ते और जरूरत की दूसरी चीजें पूरी होती हैं।",
    descriptionEn: "Drainage, access and other applicable outside work is completed.",
    whyHi: "बाहर की व्यवस्था घर के रोजमर्रा इस्तेमाल में मदद करती है।",
    whyEn: "Outside provisions support everyday use of the home.",
    sequence: 11,
    familyQuestionsHi: [
      "क्या बारिश का पानी निकालने का रास्ता तय है?",
      "क्या बाहर का काम इस घर पर लागू होता है?",
    ],
    familyQuestionsEn: [
      "Is there a plan for rainwater drainage?",
      "Which outside works apply to this home?",
    ],
    engineerCheckRequired: false,
    activities: [
      { id: "drainage", nameHi: "पानी की निकासी", nameEn: "Drainage" },
      { id: "water-tank", nameHi: "पानी की टंकी", nameEn: "Water tank" },
      { id: "external-paving", nameHi: "घर के बाहर रास्ता", nameEn: "External paving" },
      { id: "boundary-wall", nameHi: "चारदीवारी, अगर लागू हो", nameEn: "Boundary wall, if applicable" },
      { id: "gate", nameHi: "गेट", nameEn: "Gate" },
      { id: "rainwater", nameHi: "बारिश के पानी की व्यवस्था", nameEn: "Rainwater management" },
      { id: "site-cleanup", nameHi: "जगह की आखिरी सफाई", nameEn: "Final site cleanup" },
    ],
  },
  {
    id: "handover",
    nameHi: "जांच और घर की सुपुर्दगी",
    nameEn: "Inspection and handover",
    descriptionHi: "काम की आखिरी जांच, बाकी सुधार और जरूरी कागजात पूरे किए जाते हैं।",
    descriptionEn: "Final checks, remaining fixes and important documents are completed.",
    whyHi: "लिखी हुई जांच और कागजात परिवार को काम का साफ रिकॉर्ड देते हैं।",
    whyEn: "Written checks and documents give the family a clear record of the work.",
    sequence: 12,
    familyQuestionsHi: [
      "क्या पानी, बिजली और दरवाजों की जांच पूरी है?",
      "क्या बाकी सुधारों की सूची बंद हो गई है?",
      "क्या नक्शे और जरूरी कागजात परिवार को मिल गए हैं?",
    ],
    familyQuestionsEn: [
      "Are water, electrical and door checks complete?",
      "Have remaining fixes been recorded and closed?",
      "Has the family received the plans and important documents?",
    ],
    engineerCheckRequired: true,
    activities: [
      { id: "plumbing-checks", nameHi: "पानी की लाइन की जांच", nameEn: "Plumbing checks" },
      { id: "electrical-checks", nameHi: "योग्य व्यक्ति से बिजली की जांच", nameEn: "Electrical checks by qualified personnel", importance: "critical" },
      { id: "leak-checks", nameHi: "पानी रिसने की जांच", nameEn: "Water leakage checks" },
      { id: "door-window-checks", nameHi: "दरवाजे और खिड़कियों की जांच", nameEn: "Door and window checks" },
      { id: "document-collection", nameHi: "नक्शे और कागजात इकट्ठा करना", nameEn: "Collect drawings and documents" },
      { id: "defect-list", nameHi: "बाकी सुधारों की सूची", nameEn: "Defect list" },
      { id: "rectification", nameHi: "लिखे हुए सुधार पूरे करना", nameEn: "Rectification of recorded items" },
      { id: "final-handover", nameHi: "घर की आखिरी सुपुर्दगी", nameEn: "Final handover" },
    ],
  },
];

export function createInitialJourney(): ConstructionStage[] {
  return stages.map((stage, index) => ({
    ...stage,
    templateId: stage.id,
    id: stage.id,
    sequence: index + 1,
    status: "not_started",
    notApplicableReason: "",
    weight: null,
    isApplicable: true,
    plannedStartDate: null,
    actualStartDate: null,
    plannedEndDate: null,
    actualEndDate: null,
    activities: stage.activities.map((activity) => ({
      id: `${stage.id}-${activity.id}`,
      nameHi: activity.nameHi,
      nameEn: activity.nameEn,
      explanationHi:
        activity.explanationHi ??
        `${activity.nameHi} इस चरण का एक काम है। इसे मंजूर नक्शे और जिम्मेदार व्यक्ति की सलाह के अनुसार करें।`,
      explanationEn:
        activity.explanationEn ??
        `${activity.nameEn} is one task in this stage. Follow the approved plans and the responsible professional's guidance.`,
      whyHi: stage.whyHi,
      whyEn: stage.whyEn,
      importance: activity.importance ?? "normal",
      status: "not_started",
      notApplicableReason: "",
      unit: null,
      plannedQuantity: null,
      completedQuantity: null,
      weight: null,
      plannedStartDate: null,
      actualStartDate: null,
      plannedEndDate: null,
      actualEndDate: null,
      responsiblePerson: "",
      relatedExpenseIds: [],
      relatedMaterialIds: [],
      photoIds: [],
      notes: "",
      verificationStatus: "unverified",
      verifiedBy: null,
      verifiedAt: null,
      updates: [],
      quantityRevisionReason: null,
    })),
  }));
}

export function getActivityProgress(activity: ConstructionActivity) {
  if (
    activity.plannedQuantity !== null &&
    activity.plannedQuantity > 0 &&
    activity.completedQuantity !== null
  ) {
    return {
      percent: Math.min(
        100,
        Math.round((activity.completedQuantity / activity.plannedQuantity) * 100),
      ),
      method: "quantity" as const,
      verified: activity.verificationStatus === "verified",
    };
  }
  if (
    activity.status === "completed" &&
    activity.verificationStatus === "verified"
  ) {
    return { percent: 100, method: "verified-status" as const, verified: true };
  }
  return null;
}

export function getStageProgress(stage: ConstructionStage) {
  if (!stage.isApplicable) return { percent: null, reason: "not-applicable" as const };
  const applicable = stage.activities.filter(
    (activity) => activity.status !== "not_applicable",
  );
  if (!applicable.length) return { percent: null, reason: "no-activities" as const };
  if (applicable.some((activity) => activity.weight === null || activity.weight <= 0)) {
    return { percent: null, reason: "weights-missing" as const };
  }
  const progress = applicable.map((activity) => ({
    activity,
    result: getActivityProgress(activity),
  }));
  if (progress.some((item) => item.result === null)) {
    return { percent: null, reason: "progress-missing" as const };
  }
  const totalWeight = applicable.reduce((sum, activity) => sum + activity.weight!, 0);
  const percent = progress.reduce(
    (sum, item) => sum + item.result!.percent * item.activity.weight!,
    0,
  ) / totalWeight;
  return {
    percent: Math.round(percent),
    reason: null,
    verified: progress.every((item) => item.result!.verified),
    method: "weighted-activities" as const,
  };
}

export function getOverallPhysicalProgress(stages: ConstructionStage[]) {
  const applicable = stages.filter((stage) => stage.isApplicable);
  if (!applicable.length) return { percent: null, reason: "no-applicable-stages" as const };
  if (applicable.some((stage) => stage.weight === null || stage.weight <= 0)) {
    return { percent: null, reason: "weights-missing" as const };
  }
  const progress = applicable.map((stage) => ({
    stage,
    result: getStageProgress(stage),
  }));
  if (progress.some((item) => item.result.percent === null)) {
    return { percent: null, reason: "progress-missing" as const };
  }
  const totalWeight = applicable.reduce((sum, stage) => sum + stage.weight!, 0);
  const percent =
    progress.reduce(
      (sum, item) => sum + item.result.percent! * item.stage.weight!,
      0,
    ) / totalWeight;
  return {
    percent: Math.round(percent),
    reason: null,
    verified: progress.every((item) => item.result.verified),
    method: "weighted-stages" as const,
  };
}

export function getStageStatus(stage: ConstructionStage): ConstructionStatus {
  if (!stage.isApplicable) return "not_applicable";
  const applicable = stage.activities.filter(
    (activity) => activity.status !== "not_applicable",
  );
  if (!applicable.length) return "not_started";
  if (
    applicable.every(
      (activity) =>
        activity.status === "completed" &&
        activity.verificationStatus === "verified",
    )
  ) {
    return "completed";
  }
  if (applicable.some((activity) => activity.status === "in_progress" || activity.status === "needs_check")) {
    return "in_progress";
  }
  if (applicable.every((activity) => activity.status === "paused")) return "paused";
  return "not_started";
}

export function getActivityStatusCounts(activities: ConstructionActivity[]) {
  return activities.reduce(
    (counts, activity) => {
      if (activity.status === "not_applicable") return counts;
      if (
        activity.status === "completed" &&
        activity.verificationStatus === "verified"
      ) {
        counts.completed += 1;
      } else if (activity.status === "in_progress" || activity.status === "needs_check") {
        counts.ongoing += 1;
      } else {
        counts.pending += 1;
      }
      return counts;
    },
    { completed: 0, ongoing: 0, pending: 0 },
  );
}
