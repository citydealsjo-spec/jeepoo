/**
 * Jeepoo prohibited-items policy for Jordan.
 *
 * Summary based on the Jordan Customs prohibited/restricted-goods framework
 * and Jordanian laws covering firearms & ammunition, narcotics and
 * psychotropic substances, explosives, gambling, controlled medicines,
 * tobacco control, public health, intellectual-property/counterfeit goods,
 * and wildlife/endangered-species protections. Alcohol, tobacco and
 * nicotine products are treated as platform-prohibited because their sale
 * and advertising are licence/age-restricted in Jordan and unsuitable for
 * an open marketplace.
 *
 * This is a product-policy summary, NOT legal advice. Sellers remain
 * responsible for complying with all applicable Jordanian laws.
 */
export const PROHIBITED_CATEGORIES = [
  {
    id: 'weapons',
    titleAr: 'الأسلحة والذخائر والمتفجرات',
    titleEn: 'Weapons, ammunition & explosives',
    descriptionAr: 'الأسلحة النارية وقطعها وذخيرتها، والمتفجرات والألعاب النارية، وكواتم الصوت وأي أسلحة أو مكونات خاضعة لترخيص خاص.',
    descriptionEn: 'Firearms and parts, ammunition, explosives and fireworks, silencers, and any weapons or components requiring a special licence.',
    basisAr: 'قوانين الأسلحة والذخائر والمتفجرات وبضائع الجمارك المحظورة',
    basisEn: 'Firearms/ammunition/explosives laws and customs-prohibited goods',
    terms: ['firearm', 'gun', 'pistol', 'rifle', 'revolver', 'shotgun', 'ammunition', 'bullets', 'explosive', 'dynamite', 'tnt', 'silencer', 'سلاح ناري', 'مسدس', 'بندقية', 'ذخيرة', 'طلقات', 'متفجرات', 'ديناميت', 'قنبلة', 'كاتم صوت'],
  },
  {
    id: 'drugs',
    titleAr: 'المخدرات والمواد المخدرة',
    titleEn: 'Narcotics & illegal drugs',
    descriptionAr: 'المواد المخدرة والمؤثرات العقلية غير المشروعة مثل الحشيش والكوكايين والهيروين والميثامفيتامين والكبتاغون، وأي مواد خاضعة للرقابة دون ترخيص.',
    descriptionEn: 'Illegal narcotics and psychotropic substances such as cannabis, cocaine, heroin, methamphetamine and Captagon, and any controlled substances without a licence.',
    basisAr: 'قوانين المخدرات والمؤثرات العقلية وبضائع الجمارك المحظورة',
    basisEn: 'Narcotics & psychotropic substances laws and customs-prohibited goods',
    terms: ['narcotic', 'cocaine', 'heroin', 'methamphetamine', 'crystal meth', 'captagon', 'cannabis', 'marijuana', 'hashish', 'opium', 'مخدرات', 'كوكايين', 'هيروين', 'ميثامفيتامين', 'كبتاغون', 'حشيش', 'أفيون', 'مادة مخدرة'],
  },
  {
    id: 'alcohol',
    titleAr: 'المشروبات الكحولية',
    titleEn: 'Alcoholic beverages',
    descriptionAr: 'البيرة والنبيذ والمشروبات الروحية بجميع أنواعها. بيعها في الأردن مقيد بالترخيص وفئات محددة، لذلك هي محظورة على Jeepoo.',
    descriptionEn: 'Beer, wine and spirits of all kinds. Sale in Jordan is licence- and customer-restricted, so it is prohibited on Jeepoo.',
    basisAr: 'أنظمة ترخيص بيع المشروبات الكحولية والقيود الشرعية والقانونية على البيع',
    basisEn: 'Licensing rules for alcoholic-beverage sales and legal sale restrictions',
    terms: ['alcoholic', 'beer ', ' wine', 'vodka', 'whiskey', 'whisky', 'liquor', 'tequila', 'rum ', 'gin and tonic', 'مشروبات كحولية', 'كحول', 'نبيذ', 'بيرة', 'فودكا', 'ويسكي', 'خمر', 'مشروب روحي'],
  },
  {
    id: 'tobacco',
    titleAr: 'التبغ ومنتجات النيكوتين والتدخين',
    titleEn: 'Tobacco, nicotine & smoking products',
    descriptionAr: 'السجائر والتبغ والمعسل والسجائر الإلكترونية ومنتجات الفيب وجميع منتجات النيكوتين. الإعلان عنها وبيعها للمستهلكين مقيد في الأردن، لذلك هي محظورة على Jeepoo.',
    descriptionEn: 'Cigarettes, tobacco, shisha/maassel, e-cigarettes, vapes and all nicotine products. Advertising and consumer sale are restricted in Jordan, so they are prohibited on Jeepoo.',
    basisAr: 'قانون الصحة العامة وقيود الإعلان والبيع لمنتجات التبغ والنيكوتين',
    basisEn: 'Public-health and tobacco/nicotine advertising & sales restrictions',
    terms: ['cigarette', 'tobacco', 'vape', 'vaping', 'e-cigarette', 'e cigarette', 'shisha', 'hookah', 'nicotine', 'سجائر', 'تبغ', 'معسل', 'شيشة', 'سجائر إلكترونية', 'فيب', 'نيكوتين', 'دخان للبيع', 'علبة دخان'],
  },
  {
    id: 'gambling',
    titleAr: 'القمار والمراهنات',
    titleEn: 'Gambling & betting',
    descriptionAr: 'خدمات ومنتجات القمار والمراهنات وأندية القمار وأجهزة الحظ واليانصيب غير المرخص.',
    descriptionEn: 'Gambling and betting services/products, casinos, slot machines and unlicensed lotteries.',
    basisAr: 'الأحكام القانونية المانعة لتنظيم وإدارة ألعاب القمار والمراهنات',
    basisEn: 'Legal prohibitions on organising gambling and betting',
    terms: ['gambling', 'casino', 'slot machine', 'betting', 'bookmaker', 'lottery ticket', 'قمار', 'كازينو', 'ماكينة قمار', 'مراهنات', 'يانصيب', 'نادي قمار'],
  },
  {
    id: 'adult',
    titleAr: 'المنتجات والمحتوى الجنسي للبالغين',
    titleEn: 'Adult sexual products & content',
    descriptionAr: 'المحتوى الإباحي والمنتجات الجنسية الموجهة للبالغين وجميع المواد المخلة بالنظام العام والآداب.',
    descriptionEn: 'Pornographic content, adult sexual products, and any material contrary to public order or morals.',
    basisAr: 'قوانين النظام العام والآداب العامة وتنظيم المحتوى',
    basisEn: 'Public order, morals and content regulations',
    terms: ['porn', 'pornographic', 'sex toy', 'erotic toy', 'adult toy', 'إباحي', 'إباحية', 'محتوى جنسي', 'لعبة جنسية', 'ألعاب جنسية', 'منتجات جنسية'],
  },
  {
    id: 'counterfeit',
    titleAr: 'البضائع المقلدة والمزيفة والوثائق المزورة',
    titleEn: 'Counterfeit goods & fake documents',
    descriptionAr: 'العلامات والمنتجات المقلدة، والوثائق والشهادات والهويات وجوازات السفر المزورة، وأي بضائع تنتحل علامات تجارية.',
    descriptionEn: 'Counterfeit branded goods, forged documents, certificates, IDs and passports, and goods infringing trademarks.',
    basisAr: 'قوانين حماية الملكية الفكرية وحقوق العلامات التجارية والوثائق الرسمية',
    basisEn: 'Intellectual-property, trademark and official-document laws',
    terms: ['counterfeit', 'replica watch', 'replica bag', 'fake branded', ' knockoff', 'forged passport', 'fake id', 'fake documents', 'مزور', 'مزورة', 'مقلدة', 'ماركات مقلدة', 'وثائق مزورة', 'هوية مزورة', 'جواز مزور'],
  },
  {
    id: 'prescription',
    titleAr: 'الأدوية الموصوفة والمواد الخاضعة للرقابة الطبية',
    titleEn: 'Prescription & controlled medicines',
    descriptionAr: 'الأدوية التي لا تصرف إلا بوصفة طبية والمواد الخاضعة للرقابة، وأي أدوية أو مستحضرات طبية تُباع دون ترخيص صحي ساري.',
    descriptionEn: 'Prescription-only and otherwise controlled medicines, and any medicines or medical preparations sold without a valid health licence.',
    basisAr: 'قوانين الدواء والصيدلة والرقابة الصحية',
    basisEn: 'Medicines, pharmacy and health-control laws',
    terms: ['prescription-only', 'prescription only medicine', 'controlled medicine', 'أدوية بوصفة', 'دواء بوصفة', 'أدوية خاضعة للرقابة', 'بدون وصفة طبية', 'وصفة طبية مطلوبة'],
  },
  {
    id: 'wildlife',
    titleAr: 'الحيوانات المهددة بالانقراض ومنتجاتها',
    titleEn: 'Endangered wildlife & derivatives',
    descriptionAr: 'الحيوانات والنباتات المهددة بالانقراض ومنتجاتها الممنوعة مثل العاج وقرن وحيد القرن، دون تصاريح سارية.',
    descriptionEn: 'Endangered animals and plants and their prohibited derivatives such as ivory and rhino horn, without valid permits.',
    basisAr: 'اتفاقيات حماية الأنواع المهددة والتشريعات البيئية والجمركية',
    basisEn: 'Endangered-species agreements and environmental/customs rules',
    terms: ['ivory', 'rhino horn', 'endangered species', 'عاج', 'قرن وحيد القرن', 'حيوانات مهددة بالانقراض', 'أنواع مهددة'],
  },
  {
    id: 'hacking',
    titleAr: 'أدوات القرصنة والتجسس وبيع البيانات الشخصية',
    titleEn: 'Hacking, spyware & personal data',
    descriptionAr: 'برامج وأدوات الاختراق والتجسس، وخدمات فك الحظر غير المشروعة، وبيع أو تسريب البيانات الشخصية، وشهادات أو حسابات مسروقة.',
    descriptionEn: 'Hacking and spyware tools, illicit unlocking services, sale/leak of personal data, and stolen certificates or accounts.',
    basisAr: 'قوانين الجرائم الإلكترونية وحماية البيانات والأسرار التجارية',
    basisEn: 'Cybercrime, data-protection and trade-secret laws',
    terms: ['hacking service', 'spyware', 'keylogger', 'password stealer', 'stolen account', 'sell personal data', 'برامج تجسس', 'أدوات اختراق', 'قرصنة حسابات', 'بيع بيانات شخصية', 'حسابات مسروقة'],
  },
];

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064b-\u0652\u0640]/g, '') // Arabic diacritics / tatweel
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns the matched prohibited category, or null.
 * Terms are matched on normalized Arabic/English text.
 */
export function checkForbidden(...fields) {
  const haystack = ` ${normalize(fields.filter(Boolean).join('  '))} `;
  for (const category of PROHIBITED_CATEGORIES) {
    for (const term of category.terms) {
      const needle = normalize(term);
      if (needle && haystack.includes(needle)) return category;
    }
  }
  return null;
}

export function publicPolicy() {
  return {
    disclaimerAr: 'هذه قائمة ملخصة لسياسة Jeepoo مبنية على إطار البضائع المحظورة والمقيدة في الجمارك الأردنية والقوانين الأردنية ذات العلاقة. ليست مشورة قانونية، والبائع مسؤول وحده عن الالتزام بجميع القوانين. قد تحظر Jeepoo أصنافاً إضافية.',
    disclaimerEn: 'This is a summary of Jeepoo policy based on the Jordan Customs prohibited/restricted-goods framework and related Jordanian laws. It is not legal advice; the seller alone is responsible for complying with all laws. Jeepoo may prohibit additional categories.',
    categories: PROHIBITED_CATEGORIES.map(({ id, titleAr, titleEn, descriptionAr, descriptionEn, basisAr, basisEn }) => ({
      id, titleAr, titleEn, descriptionAr, descriptionEn, basisAr, basisEn,
    })),
  };
}

export function forbiddenMessage(category) {
  return `This item is in a prohibited category on Jeepoo: ${category.titleAr} / ${category.titleEn}. See the prohibited items policy. | هذا الصنف ضمن الأصناف المحظورة على Jeepoo: ${category.titleAr} / ${category.titleEn}. راجع سياسة الأصناف المحظورة.`;
}
