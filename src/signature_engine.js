/**
 * ============================================================================
 * MATHLAB v10.0 — Signature Learning & Offline Engine
 * ============================================================================
 * 100% Native Cloudflare Workers + D1 + Web Crypto (Zero external npm deps,
 * Zero wrangler.jsonc changes required).
 *
 * Modules:
 *   1. Interactive Math Skill Tree & Prerequisite Knowledge Frontier Graph
 *   2. Adaptive CAT (Computerized Adaptive Testing — IRT-style Difficulty 1..5)
 *   3. Descriptive Final Exam Simulator with Official 0.25-pt Rubric Checklist
 *   4. Live Study Hall (Web YPT Alternative + Pomodoro + 42-Day Heatmap)
 *   5. 100% Offline PWA Practice Pack & Sync Queue Reconciler
 */

import { autoCaptureExamMistakes } from './growth_engine.js';

let _v100SchemaReady = false;

// ============================================================================
// 1. Konkoor Math Prerequisite DAG (Skill Tree Nodes & Edges)
// ============================================================================

const SKILL_GRAPH_NODES = [
  { id: 'eq', topic: 'معادله و نامعادله', grade: 'دهم', x: 140, y: 70, prereqs: [], graphPreset: 'quadratic', desc: 'ریشه‌های درجه ۲، تعیین علامت و نامعادلات کسری' },
  { id: 'seq', topic: 'دنباله و الگو', grade: 'دهم', x: 380, y: 70, prereqs: ['eq'], graphPreset: 'quadratic', desc: 'دنباله حسابی، هندسی و الگوهای عددی' },
  { id: 'func', topic: 'تابع', grade: 'دهم/یازدهم', x: 620, y: 70, prereqs: ['eq'], graphPreset: 'quadratic', desc: 'دامنه، برد، ترکیب توابع، وارون و انتقال نمودار' },
  { id: 'trig', topic: 'مثلثات', grade: 'دهم/یازدهم', x: 140, y: 205, prereqs: ['func'], graphPreset: 'trig', desc: 'دایره مثلثاتی، روابط دوکمان و معادلات مثلثاتی' },
  { id: 'log', topic: 'لگاریتم و نمایی', grade: 'یازدهم', x: 380, y: 205, prereqs: ['func'], graphPreset: 'exp_log', desc: 'قوانین لگاریتم، نمودار نمایی و معادلات لگاریتمی' },
  { id: 'geo', topic: 'هندسه تحلیلی', grade: 'یازدهم', x: 620, y: 205, prereqs: ['eq', 'func'], graphPreset: 'quadratic', desc: 'فاصله، شیب خط، دایره و مقاطع مخروطی' },
  { id: 'limit', topic: 'حد و پیوستگی', grade: 'یازدهم/دوازدهم', x: 260, y: 340, prereqs: ['func', 'trig'], graphPreset: 'rational', desc: 'حدهای مبهم، حد در بی‌نهایت، مجانب‌ها و پیوستگی' },
  { id: 'prob', topic: 'احتمال و شمارش', grade: 'دهم/دوازدهم', x: 560, y: 340, prereqs: ['seq'], graphPreset: 'quadratic', desc: 'اصل شمارش، ترکیب، احتمال شرطی و پیشامدهای مستقل' },
  { id: 'deriv', topic: 'مشتق', grade: 'دوازدهم', x: 260, y: 470, prereqs: ['limit', 'trig', 'log'], graphPreset: 'tangent', desc: 'تعریف مشتق، قواعد مشتق‌گیری، مشتق زنجیره‌ای و خط مماس' },
  { id: 'app_deriv', topic: 'کاربرد مشتق', grade: 'دوازدهم', x: 520, y: 470, prereqs: ['deriv', 'geo'], graphPreset: 'tangent', desc: 'اکسترمم نسبی و مطلق، یکنوایی و بهینه‌سازی' },
];

// ============================================================================
// 2. Calibrated Adaptive CAT Bank (Difficulty 1..5 across all topics)
// ============================================================================

const CAT_BANK = [
  // Difficulty 1 (Foundation)
  { id: 'cat_01', topic: 'معادله و نامعادله', difficulty: 1, text: 'اگر x = 3 یکی از ریشه‌های معادله x² - kx + 6 = 0 باشد، مقدار k کدام است؟', options: ['3', '5', '6', '9'], correct_index: 1, explanation: 'با جایگذاری x=3 داریم: 9 - 3k + 6 = 0 => 3k = 15 => k = 5.' },
  { id: 'cat_02', topic: 'تابع', difficulty: 1, text: 'اگر f(x) = 3x - 2 باشد، مقدار f⁻¹(7) کدام است؟', options: ['2', '3', '4', '5'], correct_index: 1, explanation: '3x - 2 = 7 => 3x = 9 => x = 3.' },
  { id: 'cat_03', topic: 'دنباله و الگو', difficulty: 1, text: 'در دنباله حسابی 5, 9, 13, ... جمله هشتم کدام است؟', options: ['29', '33', '37', '41'], correct_index: 1, explanation: 'a₈ = a₁ + 7d = 5 + 7(4) = 33.' },
  { id: 'cat_04', topic: 'لگاریتم و نمایی', difficulty: 1, text: 'حاصل log₂(16) + log₅(25) کدام است؟', options: ['5', '6', '7', '8'], correct_index: 1, explanation: 'log₂(2⁴) + log₅(5²) = 4 + 2 = 6.' },
  { id: 'cat_05', topic: 'مثلثات', difficulty: 1, text: 'مقدار sin(π/6) + tan(π/4) برابر کدام عدد است؟', options: ['1', '3/2', '2', '√3/2'], correct_index: 1, explanation: 'sin(30°) = 1/2 و tan(45°) = 1؛ جمع آن‌ها 3/2 است.' },

  // Difficulty 2 (Standard)
  { id: 'cat_06', topic: 'تابع', difficulty: 2, text: 'دامنه تابع f(x) = √(6 - 2x) / (x - 1) شامل کدام مجموعه است؟', options: ['x ≤ 3 و x ≠ 1', 'x ≥ 3 و x ≠ 1', 'x < 3', 'x ≤ 3'], correct_index: 0, explanation: 'زیر رادیکال نامنفی: 6 - 2x ≥ 0 => x ≤ 3 و مخرج ناصفر: x ≠ 1.' },
  { id: 'cat_07', topic: 'حد و پیوستگی', difficulty: 2, text: 'مقدار حد lim(x→2) (x² - 4) / (x - 2) کدام است؟', options: ['0', '2', '4', 'موجود نیست'], correct_index: 2, explanation: 'صورت برابر (x-2)(x+2) است؛ پس از ساده‌سازی حاصل 2+2 = 4 است.' },
  { id: 'cat_08', topic: 'مشتق', difficulty: 2, text: 'اگر f(x) = 2x³ - 5x + 4 باشد، مقدار f\'(2) کدام است؟', options: ['15', '19', '21', '24'], correct_index: 1, explanation: "f'(x) = 6x² - 5 => f'(2) = 6(4) - 5 = 19." },
  { id: 'cat_09', topic: 'هندسه تحلیلی', difficulty: 2, text: 'فاصله نقطه (3, 4) از خط 3x + 4y - 10 = 0 چقدر است؟', options: ['2', '3', '4', '5'], correct_index: 1, explanation: 'd = |3(3) + 4(4) - 10| / √(3² + 4²) = |15| / 5 = 3.' },
  { id: 'cat_10', topic: 'احتمال و شمارش', difficulty: 2, text: 'از میان ۵ پسر و ۴ دختر، به چند طریق می‌توان یک تیم ۳ نفره شامل ۲ پسر و ۱ دختر انتخاب کرد؟', options: ['20', '30', '40', '60'], correct_index: 2, explanation: 'C(5,2) × C(4,1) = 10 × 4 = 40.' },

  // Difficulty 3 (Konkoor Level)
  { id: 'cat_11', topic: 'حد و پیوستگی', difficulty: 3, text: 'اگر تابع f(x) = (x² + ax - 6)/(x - 2) در x = 2 حد متناهی داشته باشد، مقدار a کدام است؟', options: ['1', '-1', '2', '-2'], correct_index: 0, explanation: 'برای رفع ابهام 0/0 باید صورت در x=2 صفر شود: 4 + 2a - 6 = 0 => a = 1.' },
  { id: 'cat_12', topic: 'مثلثات', difficulty: 3, text: 'اگر sin(x) + cos(x) = 4/3 باشد، مقدار sin(2x) کدام است؟', options: ['7/9', '5/9', '1/3', '8/9'], correct_index: 0, explanation: 'دو طرف را به توان ۲ می‌رسانیم: 1 + sin(2x) = 16/9 => sin(2x) = 7/9.' },
  { id: 'cat_13', topic: 'لگاریتم و نمایی', difficulty: 3, text: 'ریشه معادله log₂(x) + log₂(x - 2) = 3 کدام است؟', options: ['2', '4', '6', '8'], correct_index: 1, explanation: 'x(x-2) = 2³ = 8 => x² - 2x - 8 = 0 => x = 4 (x=-2 خارج از دامنه است).' },
  { id: 'cat_14', topic: 'مشتق', difficulty: 3, text: 'شیب خط مماس بر نمودار y = √(2x + 1) در نقطه‌ای به طول x = 4 کدام است؟', options: ['1/3', '1/6', '2/3', '1/2'], correct_index: 0, explanation: "y' = 2 / (2√(2x+1)) = 1/√(2x+1). در x=4 حاصل 1/√9 = 1/3 است." },
  { id: 'cat_15', topic: 'کاربرد مشتق', difficulty: 3, text: 'طول نقطه ماکزیمم نسبی تابع f(x) = -x³ + 3x + 2 کدام است؟', options: ['-1', '0', '1', '2'], correct_index: 2, explanation: "f'(x) = -3x² + 3 = 0 => x = ±1. تغییر علامت مشتق در x=1 از مثبت به منفی است." },

  // Difficulty 4 (Advanced Konkoor)
  { id: 'cat_16', topic: 'حد و پیوستگی', difficulty: 4, text: 'مقدار حد lim(x→-∞) (√(4x² + 3x) + 2x) کدام است؟', options: ['3/4', '-3/4', '3/2', '0'], correct_index: 1, explanation: 'در x→-∞ داریم √(4x²+3x) ≈ -2x - 3/4؛ با جمع 2x حاصل برابر -3/4 می‌شود.' },
  { id: 'cat_17', topic: 'مشتق', difficulty: 4, text: 'اگر f(x) = x·sin(x) باشد، مقدار f\'(π/2) + f\'\'(π/2) کدام است؟', options: ['1 - π/2', '1 + π/2', '-π/2', '2 - π/2'], correct_index: 0, explanation: "f'(x)=sinx+xcosx => f'(π/2)=1. f''(x)=2cosx-xsinx => f''(π/2)=-π/2. مجموع: 1-π/2." },
  { id: 'cat_18', topic: 'کاربرد مشتق', difficulty: 4, text: 'بیشترین مساحت مستطیلی که محیط آن 24 واحد است چقدر است؟', options: ['24', '32', '36', '48'], correct_index: 2, explanation: 'x+y=12 و S=x(12-x)؛ ماکزیمم در x=6 رخ می‌دهد و S = 36.' },
  { id: 'cat_19', topic: 'احتمال و شمارش', difficulty: 4, text: 'اگر P(A) = 0.5 و P(B) = 0.4 و A و B مستقل باشند، مقدار P(A ∪ B) کدام است؟', options: ['0.7', '0.75', '0.8', '0.9'], correct_index: 0, explanation: 'P(A∩B)=0.5×0.4=0.2 => P(A∪B)=0.5+0.4-0.2=0.7.' },
  { id: 'cat_20', topic: 'دنباله و الگو', difficulty: 4, text: 'مجموع جملات نامتناهی دنباله هندسی 6, 4, 8/3, ... کدام است؟', options: ['12', '15', '18', '24'], correct_index: 2, explanation: 'q = 2/3 و S = a₁ / (1 - q) = 6 / (1/3) = 18.' },

  // Difficulty 5 (Top-Rank Challenge)
  { id: 'cat_21', topic: 'کاربرد مشتق', difficulty: 5, text: 'تابع f(x) = x³ + ax² + 3x + 1 برای کدام بازه از a اکیداً صعودی روی کل R است؟', options: ['|a| ≤ 3', '|a| < 3', 'a ≥ 3', '|a| ≤ √3'], correct_index: 0, explanation: "f'(x) = 3x² + 2ax + 3 ≥ 0 => Δ/4 = a² - 9 ≤ 0 => |a| ≤ 3." },
  { id: 'cat_22', topic: 'حد و پیوستگی', difficulty: 5, text: 'مقدار lim(x→0) (1 - cos(2x)) / x² کدام است؟', options: ['1', '2', '4', '1/2'], correct_index: 1, explanation: '1 - cos(2x) = 2sin²(x)؛ پس حد برابر 2·(sinx/x)² = 2 است.' },
  { id: 'cat_23', topic: 'تابع', difficulty: 5, text: 'اگر f(x) تابعی اکیداً صعودی و f(2) = 5 باشد، مجموع ریشه‌های معادله f(x² - 3x) = 5 کدام است؟', options: ['2', '3', '-3', '5'], correct_index: 1, explanation: 'چون f یک‌به‌یک است: x² - 3x = 2 => x² - 3x - 2 = 0؛ مجموع ریشه‌ها برابر -b/a = 3.' },
  { id: 'cat_24', topic: 'مثلثات', difficulty: 5, text: 'تعداد ریشه‌های معادله sin(2x) = cos(x) در بازه [0, 2π) چند تاست؟', options: ['2', '3', '4', '5'], correct_index: 2, explanation: 'cos(x)(2sinx - 1) = 0 => cosx=0 (دو ریشه π/2 و 3π/2) و sinx=1/2 (دو ریشه π/6 و 5π/6)؛ جمعاً ۴ ریشه.' },
  { id: 'cat_25', topic: 'هندسه تحلیلی', difficulty: 5, text: 'اگر خط y = 2x + m بر دایره x² + y² = 5 مماس باشد، مقدار |m| کدام است؟', options: ['√5', '5', '10', '2√5'], correct_index: 1, explanation: 'فاصله مرکز (0,0) تا خط 2x-y+m=0 برابر شعاع √5 است: |m|/√5 = √5 => |m| = 5.' },
];

// ============================================================================
// 3. Curated Official Descriptive Final Exam Bank (امتحان نهایی تشریحی با ریزبارم ۰.۲۵)
// ============================================================================

const BUILTIN_FINAL_QUESTIONS = [
  {
    id: 'fin_12_deriv_1',
    grade: 'دوازدهم',
    topic: 'مشتق',
    title: 'معادله خط مماس بر نمودار تابع رادیکالی',
    total_score: 2.0,
    question_text: 'معادله خط مماس بر نمودار تابع f(x) = √(3x + 1) را در نقطه‌ای به طول x = 1 بنویسید.',
    model_solution: '۱) عرض نقطه تماس: y₀ = f(1) = √(3+1) = 2.\n۲) مشتق تابع: f\'(x) = 3 / (2√(3x+1)).\n۳) شیب خط مماس در x = 1: m = f\'(1) = 3 / 4.\n۴) معادله خط مماس: y - 2 = (3/4)(x - 1) => y = (3/4)x + 5/4.',
    rubric: [
      { id: 's1', label: 'محاسبه صحیح عرض نقطه تماس: y₀ = f(1) = 2', score: 0.5 },
      { id: 's2', label: 'نوشتن صحیح فرمول مشتق تابع رادیکالی: f\'(x) = u\' / (2√u)', score: 0.5 },
      { id: 's3', label: 'جایگذاری x = 1 و محاسبه شیب مماس m = 3/4', score: 0.5 },
      { id: 's4', label: 'نوشتن رابطه y - y₀ = m(x - x₀) و ساده‌سازی نهایی', score: 0.5 },
    ],
  },
  {
    id: 'fin_12_limit_1',
    grade: 'دوازدهم',
    topic: 'حد و پیوستگی',
    title: 'تعیین پارامتر برای پیوستگی تابع ضابطه‌ای',
    total_score: 2.0,
    question_text: 'مقدار a را طوری بیابید که تابع f(x) = { (x² - 4)/(x - 2) برای x ≠ 2  و  3a - 2 برای x = 2 } در نقطه x = 2 پیوسته باشد.',
    model_solution: '۱) شرط پیوستگی: lim(x→2) f(x) = f(2).\n۲) محاسبه حد با تجزیه صورت: lim (x-2)(x+2)/(x-2) = lim(x+2) = 4.\n۳) مقدار تابع: f(2) = 3a - 2.\n۴) تساوی و حل معادله: 3a - 2 = 4 => 3a = 6 => a = 2.',
    rubric: [
      { id: 's1', label: 'بیان صریح شرط پیوستگی: lim(x→2) f(x) = f(2)', score: 0.25 },
      { id: 's2', label: 'تشخیص ابهام 0/0 و تجزیه صحیح صورت به (x-2)(x+2)', score: 0.5 },
      { id: 's3', label: 'ساده‌سازی و به دست آوردن مقدار حد برابر 4', score: 0.5 },
      { id: 's4', label: 'مساوی قرار دادن 3a - 2 = 4', score: 0.25 },
      { id: 's5', label: 'حل معادله و رسیدن به جواب نهایی a = 2', score: 0.5 },
    ],
  },
  {
    id: 'fin_12_opt_1',
    grade: 'دوازدهم',
    topic: 'کاربرد مشتق',
    title: 'بهینه‌سازی و تعیین نقاط بحرانی و اکسترمم مطلق',
    total_score: 2.5,
    question_text: 'مقادیر ماکزیمم و مینیمم مطلق تابع f(x) = x³ - 3x² + 2 را در بازه بسته [-1, 3] بیابید.',
    model_solution: '۱) پیوستگی تابع چندجمله‌ای روی [-1, 3].\n۲) مشتق‌گیری: f\'(x) = 3x² - 6x = 3x(x - 2) = 0 => نقاط بحرانی x = 0 و x = 2 (هر دو داخل بازه).\n۳) محاسبه مقدار تابع در نقاط بحرانی و ابتدا و انتهای بازه:\n   f(-1) = -2، f(0) = 2، f(2) = -2، f(3) = 2.\n۴) نتیجه: ماکزیمم مطلق برابر 2 و مینیمم مطلق برابر -2.',
    rubric: [
      { id: 's1', label: 'ذکر پیوستگی تابع روی بازه بسته [-1, 3]', score: 0.25 },
      { id: 's2', label: 'مشتق‌گیری صحیح: f\'(x) = 3x² - 6x', score: 0.5 },
      { id: 's3', label: 'حل f\'(x) = 0 و یافتن نقاط بحرانی x = 0 و x = 2', score: 0.5 },
      { id: 's4', label: 'بررسی عضویت نقاط بحرانی در بازه [-1, 3]', score: 0.25 },
      { id: 's5', label: 'محاسبه دقیق مقادیر f(-1), f(0), f(2), f(3)', score: 0.5 },
      { id: 's6', label: 'اعلام نهایی ماکزیمم مطلق (2) و مینیمم مطلق (-2)', score: 0.5 },
    ],
  },
  {
    id: 'fin_11_trig_1',
    grade: 'یازدهم',
    topic: 'مثلثات',
    title: 'حل معادله مثلثاتی و یافتن جواب‌ها در بازه',
    total_score: 2.0,
    question_text: 'معادله مثلثاتی 2sin²(x) - sin(x) - 1 = 0 را حل کرده و تمام جواب‌های آن را در بازه [0, 2π] بنویسید.',
    model_solution: '۱) تغییر متغیر t = sin(x) => 2t² - t - 1 = 0.\n۲) تجزیه به (2t + 1)(t - 1) = 0 => sin(x) = 1 یا sin(x) = -1/2.\n۳) برای sin(x) = 1: x = π/2.\n۴) برای sin(x) = -1/2 در ربع سوم و چهارم: x = 7π/6 و x = 11π/6.',
    rubric: [
      { id: 's1', label: 'تشکیل و تجزیه معادله درجه دوم بر حسب sin(x)', score: 0.5 },
      { id: 's2', label: 'استخراج دو حالت sin(x) = 1 و sin(x) = -1/2', score: 0.5 },
      { id: 's3', label: 'یافتن جواب x = π/2 از حالت اول', score: 0.5 },
      { id: 's4', label: 'یافتن هر دو جواب x = 7π/6 و x = 11π/6 از حالت دوم', score: 0.5 },
    ],
  },
  {
    id: 'fin_11_log_1',
    grade: 'یازدهم',
    topic: 'لگاریتم و نمایی',
    title: 'حل معادله لگاریتمی با بررسی شرط دامنه',
    total_score: 1.75,
    question_text: 'معادله لگاریتمی log₃(x - 1) + log₃(x + 1) = 1 را حل کنید و شرط قابل قبول بودن جواب را بررسی نمایید.',
    model_solution: '۱) شرط دامنه: x - 1 > 0 و x + 1 > 0 => x > 1.\n۲) ترکیب لگاریتم‌ها: log₃((x-1)(x+1)) = 1 => x² - 1 = 3¹ = 3.\n۳) حل معادله: x² = 4 => x = 2 و x = -2.\n۴) بررسی دامنه: x = -2 غیرقابل قبول است، پس جواب فقط x = 2.',
    rubric: [
      { id: 's1', label: 'نوشتن شرط دامنه لگاریتم (x > 1)', score: 0.25 },
      { id: 's2', label: 'استفاده از قانون جمع لگاریتم‌ها: log(A)+log(B) = log(AB)', score: 0.5 },
      { id: 's3', label: 'تبدیل به فرم نمایی x² - 1 = 3 و یافتن x = ±2', score: 0.5 },
      { id: 's4', label: 'رد کردن ریشه منفی (-2) و تایید نهایی x = 2', score: 0.5 },
    ],
  },
];

// ============================================================================
// 4. Utilities
// ============================================================================

function safeParse(str, fb) {
  try { return JSON.parse(str); } catch { return fb; }
}

function getIranDateKey(date = new Date()) {
  const ist = new Date(date.getTime() + 210 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function thetaToTaraz(theta) {
  // theta in [-2.5, +2.5] -> Konkoor Taraz ~ [3500, 9500]
  return Math.round(Math.max(3200, Math.min(9800, 6200 + theta * 1250)));
}

function thetaToTargetDifficulty(theta) {
  // Maps ability theta to discrete level 1..5
  if (theta <= -1.0) return 1;
  if (theta <= -0.2) return 2;
  if (theta <= 0.6) return 3;
  if (theta <= 1.35) return 4;
  return 5;
}

// ============================================================================
// 5. D1 Schema Bootstrap (v10.0)
// ============================================================================

export async function ensureV100Schema(db) {
  if (_v100SchemaReady || !db) return;

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS adaptive_cat_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        topic_filter TEXT NOT NULL DEFAULT 'all',
        theta REAL NOT NULL DEFAULT 0.0,
        se REAL NOT NULL DEFAULT 1.0,
        asked_ids_json TEXT NOT NULL DEFAULT '[]',
        history_json TEXT NOT NULL DEFAULT '[]',
        current_q_id TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        estimated_taraz INTEGER NOT NULL DEFAULT 6200,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        finished_at TEXT
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_cat_user ON adaptive_cat_sessions (user_id, created_at DESC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS final_exam_questions (
        id TEXT PRIMARY KEY,
        grade TEXT NOT NULL DEFAULT 'دوازدهم',
        topic TEXT NOT NULL DEFAULT 'ریاضی',
        title TEXT NOT NULL,
        question_text TEXT NOT NULL,
        model_solution TEXT NOT NULL DEFAULT '',
        rubric_json TEXT NOT NULL DEFAULT '[]',
        total_score REAL NOT NULL DEFAULT 2.0,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS final_exam_attempts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        topic TEXT NOT NULL DEFAULT 'ریاضی',
        earned_score REAL NOT NULL DEFAULT 0,
        total_score REAL NOT NULL DEFAULT 2.0,
        grade_out_of_20 REAL NOT NULL DEFAULT 0,
        missed_steps_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_fin_att_user ON final_exam_attempts (user_id, created_at DESC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS study_hall_presence (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        topic TEXT NOT NULL DEFAULT 'ریاضی کنکور',
        mode TEXT NOT NULL DEFAULT 'pomodoro25',
        started_at INTEGER NOT NULL,
        last_ping_at INTEGER NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_sh_ping ON study_hall_presence (last_ping_at DESC)`),

    db.prepare(`
      CREATE TABLE IF NOT EXISTS study_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        display_name TEXT NOT NULL,
        topic TEXT NOT NULL DEFAULT 'ریاضی کنکور',
        duration_minutes INTEGER NOT NULL DEFAULT 25,
        day_key TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_study_day ON study_sessions (day_key, duration_minutes DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_study_user_day ON study_sessions (user_id, day_key)`),
  ]);

  _v100SchemaReady = true;
}

// ============================================================================
// 6. Helper: Combined Adaptive Question Pool & Combined Final Exam Bank
// ============================================================================

async function loadCatQuestionPool(db, topicFilter = 'all') {
  const pool = CAT_BANK.map((q) => ({ ...q }));

  // Enrich with teacher's own published exam questions (auto-assigned difficulty 3)
  try {
    const { results } = await db
      .prepare(`SELECT id, questions_json FROM exams ORDER BY created_at DESC LIMIT 10`)
      .all();
    for (const ex of results || []) {
      const qs = safeParse(ex.questions_json, []);
      qs.forEach((q, idx) => {
        if (!q?.text || !Array.isArray(q.options) || q.options.length !== 4) return;
        pool.push({
          id: `ex_${ex.id}_${q.id || idx}`,
          topic: String(q.topic || 'ریاضی کنکور'),
          difficulty: Math.min(5, Math.max(1, Number(q.difficulty || 3))),
          text: String(q.text),
          options: q.options.map((o) => String(o)),
          correct_index: Number(q.correct_index),
          explanation: String(q.explanation || ''),
        });
      });
    }
  } catch {}

  if (topicFilter && topicFilter !== 'all') {
    const filtered = pool.filter((q) => q.topic.includes(topicFilter) || topicFilter.includes(q.topic));
    if (filtered.length >= 3) return filtered;
  }
  return pool;
}

async function loadFinalExamQuestions(db) {
  const list = BUILTIN_FINAL_QUESTIONS.map((q) => ({ ...q, is_builtin: true }));
  try {
    const { results } = await db
      .prepare(`SELECT * FROM final_exam_questions ORDER BY created_at DESC LIMIT 100`)
      .all();
    for (const r of results || []) {
      list.unshift({
        id: r.id,
        grade: r.grade,
        topic: r.topic,
        title: r.title,
        question_text: r.question_text,
        model_solution: r.model_solution,
        rubric: safeParse(r.rubric_json, []),
        total_score: Number(r.total_score || 2.0),
        is_builtin: false,
      });
    }
  } catch {}
  return list;
}

// ============================================================================
// 7. Main Router for /api/sig/* & /api/admin/sig/*
// ============================================================================

export async function handleSignatureApi(request, env, db, { pathname, method, verifyUserSession, verifyOwnerRequest }) {
  await ensureV100Schema(db);
  const ok = (body, status = 200) => ({ status, body });
  const err = (detail, status = 400) => ({ status, body: { detail, error: detail } });

  // ------------------- A) SKILL TREE & KNOWLEDGE FRONTIER GRAPH -------------------
  if (pathname === '/api/sig/skill-tree' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);

    // Aggregate per-topic performance from submissions, mistakes, adaptive CAT, and finals
    const topicScoreAcc = {}; // topic -> { sumPct, count, unmasteredMistakes, masteredMistakes }
    const addSample = (topicName, pct, weight = 1) => {
      if (!topicName) return;
      const node = SKILL_GRAPH_NODES.find((n) => n.topic === topicName || topicName.includes(n.topic.split(' ')[0]) || n.topic.includes(topicName.split(' ')[0]));
      const key = node ? node.id : null;
      if (!key) return;
      if (!topicScoreAcc[key]) topicScoreAcc[key] = { sum: 0, w: 0, unmastered: 0, mastered: 0 };
      topicScoreAcc[key].sum += Math.max(0, Math.min(100, Number(pct))) * weight;
      topicScoreAcc[key].w += weight;
    };

    if (user) {
      const [subsRes, misRes, catRes, finRes] = await db.batch([
        db.prepare(`SELECT topic_breakdown_json FROM submissions WHERE user_id = ? OR student_id = ? ORDER BY created_at DESC LIMIT 30`).bind(user.id, user.phone),
        db.prepare(`SELECT topic, mastered FROM mistake_notebook WHERE user_id = ? LIMIT 200`).bind(user.id),
        db.prepare(`SELECT history_json FROM adaptive_cat_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 15`).bind(user.id),
        db.prepare(`SELECT topic, grade_out_of_20 FROM final_exam_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`).bind(user.id),
      ]);

      for (const s of subsRes.results || []) {
        const tb = safeParse(s.topic_breakdown_json, {});
        for (const [t, val] of Object.entries(tb)) {
          addSample(t, Math.max(0, Number(val?.percentage || 0)), 1.5);
        }
      }
      for (const c of catRes.results || []) {
        const hist = safeParse(c.history_json, []);
        for (const h of hist) {
          addSample(h.topic, h.ok ? 85 + Number(h.difficulty || 2) * 3 : 25, 1);
        }
      }
      for (const f of finRes.results || []) {
        addSample(f.topic, (Number(f.grade_out_of_20 || 0) / 20) * 100, 1.2);
      }
      for (const m of misRes.results || []) {
        const node = SKILL_GRAPH_NODES.find((n) => n.topic === m.topic || String(m.topic || '').includes(n.topic.split(' ')[0]));
        if (!node) continue;
        if (!topicScoreAcc[node.id]) topicScoreAcc[node.id] = { sum: 0, w: 0, unmastered: 0, mastered: 0 };
        if (Number(m.mastered || 0) === 1) {
          topicScoreAcc[node.id].mastered += 1;
          addSample(node.topic, 90, 0.7);
        } else {
          topicScoreAcc[node.id].unmastered += 1;
          addSample(node.topic, 30, 0.6);
        }
      }
    }

    // Compute node mastery & root-cause prerequisite warnings
    const masteryMap = {};
    for (const n of SKILL_GRAPH_NODES) {
      const acc = topicScoreAcc[n.id];
      const mastery = acc && acc.w > 0 ? Math.round(acc.sum / acc.w) : 0;
      masteryMap[n.id] = {
        mastery,
        practiced: Boolean(acc && acc.w > 0),
        unmasteredMistakes: acc?.unmastered || 0,
      };
    }

    // Flag weak prerequisites of any advanced node where student is struggling (< 65%)
    const rootCauseSet = new Set();
    for (const n of SKILL_GRAPH_NODES) {
      const m = masteryMap[n.id];
      if (m.practiced && m.mastery < 65) {
        for (const pid of n.prereqs) {
          if (masteryMap[pid].mastery < 70) {
            rootCauseSet.add(pid);
          }
        }
      }
    }

    const nodes = SKILL_GRAPH_NODES.map((n) => {
      const m = masteryMap[n.id];
      const prereqsMet = n.prereqs.every((pid) => masteryMap[pid].mastery >= 70);
      let state = 'locked';
      if (m.mastery >= 75) state = 'mastered';
      else if (rootCauseSet.has(n.id)) state = 'root_cause';
      else if (prereqsMet) state = 'frontier';
      else if (m.practiced) state = 'in_progress';

      return {
        ...n,
        mastery: m.mastery,
        practiced: m.practiced,
        unmastered_mistakes: m.unmasteredMistakes,
        state, // mastered | frontier | root_cause | in_progress | locked
      };
    });

    const frontierNodes = nodes.filter((n) => n.state === 'root_cause' || n.state === 'frontier').slice(0, 3);
    const overallMastery = Math.round(nodes.reduce((a, b) => a + b.mastery, 0) / nodes.length);

    return ok({
      authenticated: Boolean(user),
      overall_mastery: overallMastery,
      nodes,
      recommended_next: frontierNodes.map((n) => ({ id: n.id, topic: n.topic, state: n.state, mastery: n.mastery })),
    });
  }

  // ------------------- B) ADAPTIVE CAT ENGINE (IRT-STYLE) -------------------
  if (pathname === '/api/sig/cat/start' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    const body = await request.json().catch(() => ({}));
    const topicFilter = String(body.topic || 'all').trim();
    const pool = await loadCatQuestionPool(db, topicFilter);

    // Start at medium difficulty (level 2 or 3)
    const startCandidates = pool.filter((q) => q.difficulty === 2 || q.difficulty === 3);
    const firstQ = (startCandidates.length ? startCandidates : pool)[Math.floor(Math.random() * (startCandidates.length || pool.length))];
    if (!firstQ) return err('بانک سوال تطبیقی در دسترس نیست.', 500);

    const sessionId = crypto.randomUUID();
    await db
      .prepare(`
        INSERT INTO adaptive_cat_sessions (id, user_id, topic_filter, theta, se, asked_ids_json, history_json, current_q_id, status, estimated_taraz)
        VALUES (?, ?, ?, 0.0, 1.0, ?, '[]', ?, 'active', 6200)
      `)
      .bind(sessionId, user ? user.id : null, topicFilter, JSON.stringify([firstQ.id]), firstQ.id)
      .run();

    return ok({
      session_id: sessionId,
      topic_filter: topicFilter,
      step: 1,
      max_steps: 8,
      theta: 0.0,
      se: 1.0,
      estimated_taraz: 6200,
      question: {
        id: firstQ.id,
        topic: firstQ.topic,
        difficulty: firstQ.difficulty,
        text: firstQ.text,
        options: firstQ.options,
      },
    });
  }

  if (pathname === '/api/sig/cat/answer' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    const body = await request.json().catch(() => ({}));
    const sessionId = String(body.session_id || '').trim();
    const chosenIndex = body.chosen_index === null || body.chosen_index === undefined ? null : Number(body.chosen_index);

    const sess = await db
      .prepare(`SELECT * FROM adaptive_cat_sessions WHERE id = ? LIMIT 1`)
      .bind(sessionId)
      .first();
    if (!sess) return err('نشست آزمون تطبیقی یافت نشد.', 404);
    if (sess.status !== 'active') return err('این آزمون تطبیقی قبلاً پایان یافته است.', 400);

    const pool = await loadCatQuestionPool(db, sess.topic_filter);
    const curQ = pool.find((q) => q.id === sess.current_q_id) || CAT_BANK.find((q) => q.id === sess.current_q_id);
    if (!curQ) return err('سوال فعلی یافت نشد.', 404);

    const isRight = chosenIndex !== null && chosenIndex === curQ.correct_index;

    // IRT Rasch-style update: item difficulty b in [-1.6, +1.6]
    const b = (Number(curQ.difficulty || 3) - 3) * 0.8;
    const oldTheta = Number(sess.theta || 0);
    const pCorrect = 1 / (1 + Math.exp(-(oldTheta - b)));
    const history = safeParse(sess.history_json, []);
    const askedIds = safeParse(sess.asked_ids_json, []);

    const stepSize = Math.max(0.32, 0.85 / Math.sqrt(history.length + 1));
    const newTheta = Math.max(-2.4, Math.min(2.4, oldTheta + stepSize * ((isRight ? 1 : 0) - pCorrect)));
    const infoGain = pCorrect * (1 - pCorrect);
    const newSe = Math.max(0.22, Number((1 / Math.sqrt(1 / (Number(sess.se || 1) ** 2) + infoGain * 1.45)).toFixed(3)));
    const newTaraz = thetaToTaraz(newTheta);

    history.push({
      q_id: curQ.id,
      topic: curQ.topic,
      difficulty: curQ.difficulty,
      ok: isRight,
      theta_after: Number(newTheta.toFixed(2)),
      taraz_after: newTaraz,
    });

    // Save wrong answer to Mistake Notebook if logged in
    if (!isRight && user) {
      await autoCaptureExamMistakes(db, user.id, 'adaptive_cat', [curQ], { [curQ.id]: chosenIndex });
    }

    const askedSet = new Set(askedIds);
    const remaining = pool.filter((q) => !askedSet.has(q.id));
    const maxSteps = 8;
    const shouldFinish = history.length >= maxSteps || (history.length >= 6 && newSe <= 0.36) || remaining.length === 0;

    if (shouldFinish) {
      await db
        .prepare(`
          UPDATE adaptive_cat_sessions
          SET theta = ?, se = ?, history_json = ?, status = 'finished', estimated_taraz = ?,
              finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE id = ?
        `)
        .bind(newTheta, newSe, JSON.stringify(history), newTaraz, sessionId)
        .run();

      const correctCnt = history.filter((h) => h.ok).length;
      return ok({
        finished: true,
        last_result: {
          ok: isRight,
          correct_index: curQ.correct_index,
          explanation: curQ.explanation,
        },
        summary: {
          total_questions: history.length,
          correct_count: correctCnt,
          accuracy_pct: Math.round((correctCnt / Math.max(1, history.length)) * 100),
          final_theta: Number(newTheta.toFixed(2)),
          precision_se: newSe,
          estimated_taraz: newTaraz,
          history,
        },
      });
    }

    // Select next question closest to target difficulty
    const targetDiff = thetaToTargetDifficulty(newTheta);
    remaining.sort((a, bItem) => Math.abs(a.difficulty - targetDiff) - Math.abs(bItem.difficulty - targetDiff) || (Math.random() - 0.5));
    const nextQ = remaining[0];
    askedIds.push(nextQ.id);

    await db
      .prepare(`
        UPDATE adaptive_cat_sessions
        SET theta = ?, se = ?, asked_ids_json = ?, history_json = ?, current_q_id = ?, estimated_taraz = ?
        WHERE id = ?
      `)
      .bind(newTheta, newSe, JSON.stringify(askedIds), JSON.stringify(history), nextQ.id, newTaraz, sessionId)
      .run();

    return ok({
      finished: false,
      step: history.length + 1,
      max_steps: maxSteps,
      theta: Number(newTheta.toFixed(2)),
      se: newSe,
      estimated_taraz: newTaraz,
      last_result: {
        ok: isRight,
        correct_index: curQ.correct_index,
        explanation: curQ.explanation,
      },
      history,
      question: {
        id: nextQ.id,
        topic: nextQ.topic,
        difficulty: nextQ.difficulty,
        text: nextQ.text,
        options: nextQ.options,
      },
    });
  }

  // ------------------- C) DESCRIPTIVE FINAL EXAM SIMULATOR (0.25-PT RUBRIC) -------------------
  if (pathname === '/api/sig/finals/questions' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    const questions = await loadFinalExamQuestions(db);
    let recentAttempts = [];
    let avgOutOf20 = null;

    if (user) {
      const { results } = await db
        .prepare(`SELECT * FROM final_exam_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
        .bind(user.id)
        .all();
      recentAttempts = (results || []).map((r) => ({
        id: r.id,
        question_id: r.question_id,
        topic: r.topic,
        earned_score: Number(r.earned_score),
        total_score: Number(r.total_score),
        grade_out_of_20: Number(r.grade_out_of_20),
        missed_steps: safeParse(r.missed_steps_json, []),
        created_at: r.created_at,
      }));
      if (recentAttempts.length) {
        avgOutOf20 = Number((recentAttempts.reduce((a, b) => a + b.grade_out_of_20, 0) / recentAttempts.length).toFixed(2));
      }
    }

    return ok({
      authenticated: Boolean(user),
      questions,
      recent_attempts: recentAttempts,
      avg_out_of_20: avgOutOf20,
    });
  }

  if (pathname === '/api/sig/finals/submit' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    const body = await request.json().catch(() => ({}));
    const qId = String(body.question_id || '').trim();
    const checkedIds = new Set(Array.isArray(body.checked_step_ids) ? body.checked_step_ids.map(String) : []);

    const allQs = await loadFinalExamQuestions(db);
    const q = allQs.find((x) => x.id === qId);
    if (!q) return err('سوال امتحان نهایی پیدا نشد.', 404);

    let earned = 0;
    let total = 0;
    const missedSteps = [];

    for (const step of q.rubric || []) {
      const sc = Number(step.score || 0.25);
      total += sc;
      if (checkedIds.has(String(step.id))) earned += sc;
      else missedSteps.push({ label: step.label, score: sc });
    }

    const finalTotal = total > 0 ? total : Number(q.total_score || 2);
    const gradeOutOf20 = Number(((earned / finalTotal) * 20).toFixed(2));

    if (user) {
      await db
        .prepare(`
          INSERT INTO final_exam_attempts (id, user_id, question_id, topic, earned_score, total_score, grade_out_of_20, missed_steps_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(
          crypto.randomUUID(),
          user.id,
          q.id,
          q.topic,
          earned,
          finalTotal,
          gradeOutOf20,
          JSON.stringify(missedSteps)
        )
        .run();
    }

    return ok({
      saved: Boolean(user),
      earned_score: Number(earned.toFixed(2)),
      total_score: Number(finalTotal.toFixed(2)),
      grade_out_of_20: gradeOutOf20,
      missed_steps: missedSteps,
    });
  }

  if (pathname === '/api/admin/sig/finals/questions' && method === 'POST') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);
    const body = await request.json().catch(() => ({}));
    const grade = String(body.grade || 'دوازدهم').trim().slice(0, 30);
    const topic = String(body.topic || 'ریاضی').trim().slice(0, 80);
    const title = String(body.title || '').trim().slice(0, 160);
    const qText = String(body.question_text || '').trim().slice(0, 1200);
    const modelSol = String(body.model_solution || '').trim().slice(0, 2000);
    const rawRubric = Array.isArray(body.rubric) ? body.rubric : [];

    const cleanRubric = rawRubric
      .map((r, i) => ({
        id: `st_${i + 1}`,
        label: String(r.label || '').trim().slice(0, 220),
        score: Math.max(0.25, Math.min(5, Number(r.score || 0.25))),
      }))
      .filter((r) => r.label.length > 0);

    if (!title || !qText || !cleanRubric.length) {
      return err('عنوان، صورت سوال و حداقل یک بند ریزبارم ۰.۲۵ نمره‌ای الزامی است.', 400);
    }

    const totalScore = Number(cleanRubric.reduce((a, b) => a + b.score, 0).toFixed(2));
    const id = crypto.randomUUID();
    await db
      .prepare(`
        INSERT INTO final_exam_questions (id, grade, topic, title, question_text, model_solution, rubric_json, total_score)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(id, grade, topic, title, qText, modelSol, JSON.stringify(cleanRubric), totalScore)
      .run();

    return ok({ created: true, id, total_score: totalScore }, 201);
  }

  const delFinMatch = pathname.match(/^\/api\/admin\/sig\/finals\/questions\/([^/]+)$/);
  if (delFinMatch && method === 'DELETE') {
    const owner = await verifyOwnerRequest(request, env, db);
    if (!owner) return err('فقط مالک سایت مجاز است.', 401);
    await db.prepare(`DELETE FROM final_exam_questions WHERE id = ?`).bind(decodeURIComponent(delFinMatch[1])).run();
    return ok({ deleted: true });
  }

  // ------------------- D) LIVE STUDY HALL (WEB YPT + POMODORO + HEATMAP) -------------------
  if (pathname === '/api/sig/study-hall/status' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    const nowSec = Math.floor(Date.now() / 1000);
    const activeCutoff = nowSec - 95;
    const todayKey = getIranDateKey();

    const queries = [
      db.prepare(`SELECT user_id, display_name, topic, mode, started_at, last_ping_at FROM study_hall_presence WHERE last_ping_at >= ? ORDER BY started_at ASC LIMIT 60`).bind(activeCutoff),
      db.prepare(`
        SELECT display_name, SUM(duration_minutes) AS total_min
        FROM study_sessions
        WHERE day_key = ?
        GROUP BY user_id, display_name
        ORDER BY total_min DESC
        LIMIT 15
      `).bind(todayKey),
    ];

    if (user) {
      const cutoffDate = getIranDateKey(new Date(Date.now() - 42 * 86400 * 1000));
      queries.push(
        db.prepare(`
          SELECT day_key, SUM(duration_minutes) AS total_min
          FROM study_sessions
          WHERE user_id = ? AND day_key >= ?
          GROUP BY day_key
          ORDER BY day_key ASC
        `).bind(user.id, cutoffDate)
      );
    }

    const results = await db.batch(queries);
    const activeNow = (results[0].results || []).map((r) => ({
      display_name: r.display_name,
      topic: r.topic,
      mode: r.mode,
      elapsed_minutes: Math.max(0, Math.floor((nowSec - Number(r.started_at || nowSec)) / 60)),
      is_me: Boolean(user && r.user_id === user.id),
    }));

    const todayLeaderboard = (results[1].results || []).map((r) => ({
      display_name: r.display_name,
      total_minutes: Number(r.total_min || 0),
    }));

    const heatmap = {};
    let total42Days = 0;
    let todayMinutes = 0;
    if (user && results[2]) {
      for (const h of results[2].results || []) {
        const mins = Number(h.total_min || 0);
        heatmap[h.day_key] = mins;
        total42Days += mins;
        if (h.day_key === todayKey) todayMinutes = mins;
      }
    }

    return ok({
      authenticated: Boolean(user),
      today_key: todayKey,
      online_count: activeNow.length,
      active_students: activeNow,
      today_leaderboard: todayLeaderboard,
      my_stats: user ? { today_minutes: todayMinutes, total_42d_minutes: total42Days, heatmap } : null,
    });
  }

  if (pathname === '/api/sig/study-hall/ping' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('برای حضور زنده در سالن مطالعه ابتدا وارد حساب کاربری شوید.', 401);
    const body = await request.json().catch(() => ({}));
    const topic = String(body.topic || 'ریاضی کنکور').trim().slice(0, 60);
    const mode = String(body.mode || 'pomodoro25').trim().slice(0, 30);
    const nowSec = Math.floor(Date.now() / 1000);
    const startedAt = Number(body.started_at || 0) > 0 ? Math.min(nowSec, Math.floor(Number(body.started_at))) : nowSec;

    await db
      .prepare(`
        INSERT INTO study_hall_presence (user_id, display_name, topic, mode, started_at, last_ping_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          display_name = excluded.display_name,
          topic = excluded.topic,
          mode = excluded.mode,
          last_ping_at = excluded.last_ping_at
      `)
      .bind(user.id, user.full_name, topic, mode, startedAt, nowSec)
      .run();

    return ok({ ok: true, now_sec: nowSec });
  }

  if (pathname === '/api/sig/study-hall/stop' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('وارد حساب کاربری شوید.', 401);
    const body = await request.json().catch(() => ({}));
    const topic = String(body.topic || 'ریاضی کنکور').trim().slice(0, 60);
    const mins = Math.max(0, Math.min(480, Math.floor(Number(body.duration_minutes || 0))));
    const todayKey = getIranDateKey();

    const stmts = [db.prepare(`DELETE FROM study_hall_presence WHERE user_id = ?`).bind(user.id)];
    if (mins >= 1) {
      stmts.push(
        db
          .prepare(`
            INSERT INTO study_sessions (id, user_id, display_name, topic, duration_minutes, day_key)
            VALUES (?, ?, ?, ?, ?, ?)
          `)
          .bind(crypto.randomUUID(), user.id, user.full_name, topic, mins, todayKey)
      );
    }
    await db.batch(stmts);
    return ok({ stopped: true, logged_minutes: mins });
  }

  // ------------------- E) 100% OFFLINE PWA PRACTICE PACK & SYNC -------------------
  if (pathname === '/api/sig/offline/pack' && method === 'GET') {
    const user = await verifyUserSession(request, env, db);
    const [exRes, finals] = await Promise.all([
      db.prepare(`SELECT id, title, subtitle, duration_minutes, negative_marking, questions_json FROM exams ORDER BY created_at DESC LIMIT 20`).all(),
      loadFinalExamQuestions(db),
    ]);

    const offlineExams = (exRes.results || []).map((ex) => ({
      id: ex.id,
      title: ex.title,
      subtitle: ex.subtitle || '',
      duration_minutes: Number(ex.duration_minutes || 30),
      negative_marking: Boolean(ex.negative_marking),
      questions: safeParse(ex.questions_json, []),
    }));

    let mistakes = [];
    if (user) {
      const mRes = await db
        .prepare(`SELECT id, topic, question_text, options_json, correct_index, explanation, reason_tag, streak_correct, mastered FROM mistake_notebook WHERE user_id = ? AND mastered = 0 LIMIT 120`)
        .bind(user.id)
        .all();
      mistakes = (mRes.results || []).map((r) => ({
        id: r.id,
        topic: r.topic,
        question_text: r.question_text,
        options: safeParse(r.options_json, []),
        correct_index: Number(r.correct_index),
        explanation: r.explanation,
        reason_tag: r.reason_tag || '',
        streak_correct: Number(r.streak_correct || 0),
      }));
    }

    return ok({
      version: '10.0',
      downloaded_at: new Date().toISOString(),
      authenticated: Boolean(user),
      exams: offlineExams,
      mistakes,
      cat_bank: CAT_BANK,
      finals,
    });
  }

  if (pathname === '/api/sig/offline/sync' && method === 'POST') {
    const user = await verifyUserSession(request, env, db);
    if (!user) return err('برای همگام‌سازی نتایج آفلاین با حساب کاربری، ابتدا وارد شوید.', 401);

    const body = await request.json().catch(() => ({}));
    const queue = Array.isArray(body.queue) ? body.queue.slice(0, 100) : [];
    const nowSec = Math.floor(Date.now() / 1000);
    let syncedCount = 0;

    for (const item of queue) {
      try {
        if (item.type === 'mistake_review' && item.id) {
          const row = await db.prepare(`SELECT streak_correct FROM mistake_notebook WHERE id = ? AND user_id = ? LIMIT 1`).bind(item.id, user.id).first();
          if (row) {
            const newStreak = item.is_correct ? Number(row.streak_correct || 0) + 1 : 0;
            const mastered = newStreak >= 3 ? 1 : 0;
            const days = !item.is_correct ? 1 : newStreak === 1 ? 2 : newStreak === 2 ? 5 : 30;
            await db
              .prepare(`UPDATE mistake_notebook SET streak_correct = ?, mastered = ?, next_review_at = ?, last_reviewed_at = ? WHERE id = ? AND user_id = ?`)
              .bind(newStreak, mastered, nowSec + days * 86400, nowSec, item.id, user.id)
              .run();
            syncedCount++;
          }
        } else if (item.type === 'study_session' && Number(item.duration_minutes || 0) >= 1) {
          await db
            .prepare(`INSERT INTO study_sessions (id, user_id, display_name, topic, duration_minutes, day_key) VALUES (?, ?, ?, ?, ?, ?)`)
            .bind(
              crypto.randomUUID(),
              user.id,
              user.full_name,
              String(item.topic || 'تمرین آفلاین').slice(0, 60),
              Math.min(480, Math.floor(Number(item.duration_minutes))),
              String(item.day_key || getIranDateKey()).slice(0, 10)
            )
            .run();
          syncedCount++;
        } else if (item.type === 'final_attempt' && item.question_id) {
          await db
            .prepare(`INSERT INTO final_exam_attempts (id, user_id, question_id, topic, earned_score, total_score, grade_out_of_20, missed_steps_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(
              crypto.randomUUID(),
              user.id,
              String(item.question_id),
              String(item.topic || 'ریاضی'),
              Number(item.earned_score || 0),
              Number(item.total_score || 2),
              Number(item.grade_out_of_20 || 0),
              JSON.stringify(Array.isArray(item.missed_steps) ? item.missed_steps : [])
            )
            .run();
          syncedCount++;
        } else if (item.type === 'offline_exam' && item.exam_id) {
          const ex = await db.prepare(`SELECT questions_json FROM exams WHERE id = ? LIMIT 1`).bind(item.exam_id).first();
          const qs = ex ? safeParse(ex.questions_json, []) : [];
          if (qs.length) {
            await autoCaptureExamMistakes(db, user.id, item.exam_id, qs, item.answers || {});
          }
          await db
            .prepare(`
              INSERT INTO submissions (
                id, idempotency_key, exam_id, student_name, student_id, user_id, answers_json,
                correct_count, wrong_count, blank_count, percentage, estimated_taraz,
                topic_breakdown_json, elapsed_seconds, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(idempotency_key) DO NOTHING
            `)
            .bind(
              crypto.randomUUID(),
              String(item.idempotency_key || `off_${user.id}_${Date.now()}_${Math.random()}`).slice(0, 140),
              String(item.exam_id),
              user.full_name,
              user.phone,
              user.id,
              JSON.stringify(item.answers || {}),
              Number(item.correct || 0),
              Number(item.wrong || 0),
              Number(item.blank || 0),
              Number(item.percentage || 0),
              Number(item.estimated_taraz || 5000),
              JSON.stringify(item.topic_breakdown || {}),
              Number(item.elapsed_seconds || 0),
              item.created_at || new Date().toISOString()
            )
            .run();
          syncedCount++;
        }
      } catch {}
    }

    return ok({ synced: true, synced_count: syncedCount, total_received: queue.length });
  }

  return null;
}
