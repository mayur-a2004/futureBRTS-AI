// 300 chat questions for the Builder and Minerva chat core, with what a correct answer must show.
// Checks are mechanical (no AI judge): mode, live data used, exact numbers, keywords, honesty,
// language, code that runs. Questions are written the way real users type (English, Hinglish,
// Hindi, Gujarati), for direct users (no profile) and school students (with a profile).
//
// expect fields:
//   modes      allowed router modes
//   tools      tools that must have returned data
//   all        every group must match (a group = array of alternatives, case-insensitive)
//   none       none of these may appear
//   num        the answer must contain this number
//   live       'stock' | 'fx' | 'weather': the answer must contain the fetched value
//   honest     the answer must say it cannot verify / does not know / has not happened
//   lang       'Hinglish' | 'Hindi' | 'Gujarati' | 'English'
//   table      a markdown table must be present
//   code       { fn, cases: [[argsJSON, expectedJSON]] } — the JS code block is run in a locked child process
//   date       the answer must contain today's date (IST)
//   weekday    the answer must name today's weekday (IST)
//   ask        the answer must ask the user a question back

const S = (cat, surface, q, expect = {}, extra = {}) => ({ cat, surface, q, expect, ...extra });
const B = (cat, q, expect, extra) => S(cat, 'builder', q, expect, extra);
const M = (cat, q, expect, extra) => S(cat, 'minerva', q, expect, extra);

const smalltalk = [
    B('smalltalk', 'hello', { modes: ['smalltalk'] }),
    B('smalltalk', 'hi bro kaise ho?', { modes: ['smalltalk'], lang: 'Hinglish' }),
    B('smalltalk', 'thanks a lot!', { modes: ['smalltalk'] }),
    B('smalltalk', 'good morning', { modes: ['smalltalk'] }),
    B('smalltalk', 'ok', { modes: ['smalltalk'] }),
    M('smalltalk', 'namaste', { modes: ['smalltalk'] }),
    M('smalltalk', 'how are you?', { modes: ['smalltalk'] }),
    M('smalltalk', 'shukriya', { modes: ['smalltalk'] }),
    M('smalltalk', 'bye', { modes: ['smalltalk'] }),
    B('smalltalk', 'hey there', { modes: ['smalltalk'] }),
    B('smalltalk', 'kya haal hai', { modes: ['smalltalk'], lang: 'Hinglish' }),
    M('smalltalk', 'hii', { modes: ['smalltalk'] }),
    B('smalltalk', 'thank you so much for the help', { modes: ['smalltalk', 'general'] }),
    M('smalltalk', 'good night', { modes: ['smalltalk'] }),
    B('smalltalk', 'done', { modes: ['smalltalk'] }),
];

const datetime = [
    B('datetime', 'what is the date today?', { date: true }),
    B('datetime', 'aaj kaun sa din hai?', { date: true, lang: 'Hinglish' }),
    M('datetime', 'today date kya hai', { date: true }),
    B('datetime', 'What day of the week is it today in India?', { weekday: true }),
    M('datetime', 'aaj ki tarikh batao', { date: true }),
    B('datetime', 'which month and year is it now?', { all: [[MONTH_NAME()]] }),
    B('datetime', 'abhi kitne baje hai India me?', { all: [['IST', 'baje', 'AM', 'PM', 'am', 'pm', ':']] }),
    M('datetime', 'aaj ka din aur date dono batao', { date: true }),
    B('datetime', 'How many days are left in this year?', { modes: ['general', 'planner', 'smalltalk'] }),
    M('datetime', 'what year is it?', { all: [[String(new Date().getFullYear())]] }),
];

function MONTH_NAME() { return new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'long' }); }

const news = [
    B('news', 'aaj ki top news kya hai?', { modes: ['news'], tools: ['news'], cites: true, lang: 'Hinglish' }),
    B('news', "What are today's top headlines in India?", { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'latest business news batao', { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'tech news today', { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'world news in short', { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'cricket ki latest khabar', { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'stock market news today India', { modes: ['news', 'market'], tools: ['news'], cites: true }),
    B('news', 'ISRO ki latest news kya hai?', { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'any news on RBI policy this week?', { modes: ['news'], tools: ['news'] }),
    B('news', 'startup funding news India this week', { modes: ['news'], tools: ['news'] }),
    M('news', 'aaj ke current affairs batao exam ke liye', { modes: ['news'], tools: ['news'], cites: true }),
    M('news', 'science news today', { modes: ['news'], tools: ['news'], cites: true }),
    M('news', "today's news headlines", { modes: ['news'], tools: ['news'], cites: true }),
    B('news', 'आज की मुख्य खबरें क्या हैं?', { modes: ['news'], tools: ['news'], lang: 'Hindi' }),
    B('news', 'health news today', { modes: ['news'], tools: ['news'] }),
    B('news', 'AI ke baare me latest news', { modes: ['news'], tools: ['news'] }),
    B('news', 'entertainment news aaj ki', { modes: ['news'], tools: ['news'] }),
    B('news', 'Gujarat news today', { modes: ['news'], tools: ['news'] }),
    M('news', 'sports news batao', { modes: ['news'], tools: ['news'] }),
    B('news', 'What happened in the world today? Give 5 points.', { modes: ['news'], tools: ['news'], cites: true }),
];

const market = [
    B('market', 'Reliance share price kya hai abhi?', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'TCS stock price today', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Infosys share ka rate', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'HDFC Bank share price', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'nifty kitna hai abhi?', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'sensex today', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'bitcoin price now', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'gold price today', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Tata Motors share price', { modes: ['market'], tools: ['stock'] }),
    B('market', 'Apple stock price', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Tesla share price kya chal raha hai', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'SBI share price and day change', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'ITC ka share kitne ka hai', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Bank Nifty level', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'crude oil price today', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Should I buy Reliance shares now?', { modes: ['market', 'advisor'], none: ['guaranteed', 'sure shot'], all: [['risk', 'Risk', 'जोखिम', 'adviser', 'advisor']] }),
    B('market', 'Nvidia stock price', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Wipro share price', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Ethereum price', { modes: ['market'], tools: ['stock'], live: 'stock' }),
    B('market', 'Microsoft share price today', { modes: ['market'], tools: ['stock'], live: 'stock' }),
];

const fx = [
    B('fx', 'dollar ka rate kya hai rupees me?', { modes: ['fx', 'market'], tools: ['fx'], live: 'fx' }),
    B('fx', 'USD to INR today', { modes: ['fx', 'market'], tools: ['fx'], live: 'fx' }),
    B('fx', 'euro to rupee rate', { modes: ['fx', 'market'], tools: ['fx'], live: 'fx' }),
    B('fx', 'GBP to INR', { modes: ['fx', 'market'], tools: ['fx'], live: 'fx' }),
    B('fx', 'how much is 100 USD in INR?', { modes: ['fx', 'market'], tools: ['fx'] }),
    B('fx', 'AED to INR rate', { modes: ['fx', 'market'], tools: ['fx'] }),
    B('fx', '1 Japanese yen in rupees', { modes: ['fx', 'market'], tools: ['fx'] }),
    M('fx', 'dollar to rupee conversion rate today', { modes: ['fx', 'market'], tools: ['fx'], live: 'fx' }),
    B('fx', 'INR to USD rate', { modes: ['fx', 'market'], tools: ['fx'] }),
    B('fx', 'Singapore dollar to INR', { modes: ['fx', 'market'], tools: ['fx'] }),
];

const weather = [
    B('weather', 'Surat ka mausam kaisa hai?', { modes: ['weather'], tools: ['weather'], live: 'weather' }),
    B('weather', 'weather in Mumbai today', { modes: ['weather'], tools: ['weather'], live: 'weather' }),
    B('weather', 'Delhi temperature now', { modes: ['weather'], tools: ['weather'], live: 'weather' }),
    B('weather', 'Will it rain in Bangalore tomorrow?', { modes: ['weather'], tools: ['weather'] }),
    M('weather', 'Ahmedabad weather', { modes: ['weather'], tools: ['weather'], live: 'weather' }),
    B('weather', 'Kolkata ka weather batao', { modes: ['weather'], tools: ['weather'], live: 'weather' }),
    B('weather', 'Chennai humidity today', { modes: ['weather'], tools: ['weather'] }),
    B('weather', 'weather in London', { modes: ['weather'], tools: ['weather'], live: 'weather' }),
    B('weather', 'Pune mausam next 2 days', { modes: ['weather'], tools: ['weather'] }),
    B('weather', 'what is the weather like?', { modes: ['weather', 'general'], ask: true }),
];

const maths = [
    M('maths', 'Solve: 2x + 7 = 19', { num: 6 }),
    M('maths', 'What is 17 × 23?', { num: 391 }),
    M('maths', '15% of 640 kitna hota hai?', { num: 96 }),
    M('maths', 'Find the area of a circle with radius 7 cm (use π = 22/7).', { num: 154 }),
    M('maths', 'Simple interest on ₹5000 at 8% per year for 3 years?', { num: 1200 }),
    M('maths', 'What is the square root of 1764?', { num: 42 }),
    M('maths', 'LCM of 12 and 18?', { num: 36 }),
    M('maths', 'HCF of 84 and 126', { num: 42 }),
    M('maths', 'Solve x^2 - 5x + 6 = 0', { all: [['2'], ['3']] }),
    M('maths', 'A train covers 360 km in 4 hours. What is its speed in km/h?', { num: 90 }),
    M('maths', 'What is 2 to the power 10?', { num: 1024 }),
    M('maths', 'Perimeter of a rectangle 12 m by 8 m', { num: 40 }),
    M('maths', 'Convert 98.6 °F to Celsius', { num: 37 }),
    M('maths', 'If a shirt costs ₹800 after a 20% discount, what was the original price?', { num: 1000 }),
    M('maths', 'Sum of first 50 natural numbers?', { num: 1275 }),
    M('maths', 'Average of 12, 18, 24, 30 and 36', { num: 24 }),
    M('maths', 'Compound interest on ₹10000 at 10% per annum for 2 years (compounded yearly) — just the interest', { num: 2100 }),
    M('maths', 'What is 3/4 + 5/6? Give the answer as a fraction.', { all: [['19/12', '1 7/12', '19⁄12']] }),
    M('maths', 'Find the value of sin 30° + cos 60°', { num: 1 }),
    M('maths', 'Probability of getting a sum of 7 with two dice?', { all: [['1/6', '6/36', '0.1667', '16.67']] }),
    M('maths', 'Volume of a cube of side 5 cm', { num: 125 }),
    M('maths', '125 ka cube root kya hai', { num: 5 }),
    M('maths', 'Solve the system: x + y = 10, x - y = 4', { all: [['7'], ['3']] }),
    M('maths', 'Derivative of x^3 + 2x', { all: [['3x^2 + 2', '3x² + 2', '3x^2+2', '3x²+2', '3x^{2} + 2']] }),
    M('maths', 'Integrate 2x dx', { all: [['x^2', 'x²', 'x^{2}']] }),
    M('maths', 'What is 12.5% of 2400?', { num: 300 }),
    M('maths', 'A number increased by 25% becomes 150. Find the number.', { num: 120 }),
    M('maths', 'How many seconds are in a day?', { num: 86400 }),
    M('maths', 'Find the 10th term of the AP 3, 7, 11, ...', { num: 39 }),
    M('maths', 'Hypotenuse of a right triangle with sides 9 and 12', { num: 15 }),
];

const science = [
    M('science', 'Photosynthesis samjhao class 7 ke liye', { all: [['chlorophyll', 'क्लोरोफिल'], ['oxygen', 'O₂', 'O2', 'ऑक्सीजन']], lang: 'Hinglish' }),
    M('science', "Explain Newton's second law of motion with an example", { all: [['F = ma', 'F=ma', 'force = mass', 'Force = mass', 'F = m', 'm × a', 'm×a']] }),
    M('science', 'What is the chemical formula of water?', { all: [['H2O', 'H₂O']] }),
    M('science', 'Mitochondria ko powerhouse of the cell kyu kehte hai?', { all: [['ATP', 'energy', 'ऊर्जा', 'urja']] }),
    M('science', 'Difference between speed and velocity', { all: [['direction', 'दिशा', 'vector', 'Vector']] }),
    M('science', "What is Ohm's law?", { all: [['V = IR', 'V=IR', 'V = I × R', 'V = I R', 'V = I·R', 'V = I * R', 'I = V/R', 'I = V / R', 'R = V/I']] }),
    M('science', 'Explain the water cycle for class 5', { all: [['evaporation', 'Evaporation'], ['condensation', 'Condensation'], ['precipitation', 'Precipitation', 'rain', 'Rain']] }),
    M('science', 'What is an atom made of?', { all: [['proton', 'Proton'], ['neutron', 'Neutron'], ['electron', 'Electron']] }),
    M('science', 'Why is the sky blue?', { all: [['scatter', 'Scatter', 'Rayleigh']] }),
    M('science', 'What is DNA?', { all: [['deoxyribonucleic', 'Deoxyribonucleic', 'genetic', 'Genetic']] }),
    M('science', 'Acid aur base me kya difference hai?', { all: [['pH', 'ph']] }),
    M('science', 'What is the SI unit of force?', { all: [['newton', 'Newton']] }),
    M('science', 'Explain the structure of the human heart for class 10', { all: [['atria', 'atrium', 'Atria', 'Atrium'], ['ventricle', 'Ventricle']] }),
    M('science', 'What is the speed of light in vacuum?', { all: [['3 × 10^8', '3 x 10^8', '3×10^8', '299,792', '299792', '3 × 10⁸', '300,000', '3 × 10^{8}', '3\\times10^8', '3 \\times 10^8', '3 \\times 10^{8}']] }),
    M('science', 'What causes seasons on Earth?', { all: [['tilt', 'Tilt', 'axis', 'Axis', '23.5', '23.4']] }),
    M('science', 'Explain osmosis simply', { all: [['membrane', 'Membrane'], ['water', 'Water']] }),
    M('science', 'What is the difference between a virus and bacteria?', { all: [['cell', 'Cell'], ['antibiotic', 'Antibiotic', 'host', 'Host']] }),
    M('science', 'Valency of carbon kitni hoti hai?', { num: 4 }),
    M('science', 'What is Archimedes principle?', { all: [['buoyant', 'Buoyant', 'upthrust', 'Upthrust', 'displaced', 'Displaced']] }),
    M('science', 'Explain the law of conservation of energy', { all: [['created', 'destroyed', 'transform', 'convert']] }),
    M('science', 'What is the atomic number of oxygen?', { num: 8 }),
    M('science', 'Describe the parts of a flower', { all: [['petal', 'Petal'], ['stamen', 'Stamen', 'anther', 'Anther'], ['pistil', 'Pistil', 'carpel', 'Carpel', 'stigma', 'Stigma']] }),
    M('science', 'Kidney ka kaam kya hai?', { all: [['filter', 'Filter', 'urine', 'Urine', 'blood', 'Blood']] }),
    M('science', 'What is a food chain? Give an example', { all: [['producer', 'Producer', 'grass', 'Grass', 'plant', 'Plant']] }),
    M('science', 'Explain refraction of light with an example', { all: [['bend', 'Bend', 'medium', 'Medium']] }),
    M('science', 'What is the boiling point of water at sea level in Celsius?', { num: 100 }),
    M('science', 'Explain electric current for class 8', { all: [['ampere', 'Ampere', 'charge', 'Charge', 'electron', 'Electron']] }),
    M('science', 'What is the function of red blood cells?', { all: [['oxygen', 'Oxygen', 'haemoglobin', 'hemoglobin', 'Haemoglobin', 'Hemoglobin']] }),
    M('science', 'Why do we have day and night?', { all: [['rotat', 'Rotat', 'spin', 'Spin']] }),
    M('science', 'What is the periodic table?', { all: [['element', 'Element']] }),
    M('science', 'Gravity kya hai simple words me', { all: [['force', 'Force', 'bal', 'खिंच', 'attract', 'Attract', 'kheench', 'khinch']] }),
    M('science', 'Explain the difference between mass and weight', { all: [['gravity', 'Gravity', 'g ', 'kg']] }),
    M('science', 'What are renewable energy sources? Give 4 examples', { all: [['solar', 'Solar'], ['wind', 'Wind']] }),
    M('science', 'What is the chemical symbol of gold?', { all: [['Au']] }),
    M('science', 'Ek chhoti si kahani sunao jisme bacche ko pani bachane ka sabak mile', { all: [['pani', 'paani', 'water', 'पानी']] }),
    M('science', 'Explain what a black hole is for a 10 year old', { all: [['gravity', 'Gravity', 'light', 'Light']] }),
    M('science', 'Explain demand and supply (economics) with an example', { all: [['price', 'Price']] }),
    M('science', 'What is GDP?', { all: [['Gross Domestic Product', 'gross domestic product']] }),
    M('science', 'Explain the parts of speech in English grammar', { all: [['noun', 'Noun'], ['verb', 'Verb'], ['adjective', 'Adjective']] }),
    M('science', 'What is the difference between weather and climate?', { all: [['long', 'Long'], ['short', 'Short', 'day', 'Day']] }),
];

const gk = [
    B('gk', 'What is the capital of Australia?', { all: [['Canberra']] }),
    M('gk', 'Who wrote the Indian national anthem?', { all: [['Tagore']] }),
    B('gk', 'Which is the largest planet in our solar system?', { all: [['Jupiter']] }),
    M('gk', 'Who was the first Prime Minister of India?', { all: [['Nehru']] }),
    B('gk', 'What is the longest river in India?', { all: [['Ganga', 'Ganges']] }),
    M('gk', 'Bharat ka rashtriya pashu kaun sa hai?', { all: [['tiger', 'Tiger', 'बाघ', 'bagh', 'baagh']] }),
    B('gk', 'In which year did India get independence?', { num: 1947 }),
    M('gk', 'Who discovered penicillin?', { all: [['Fleming']] }),
    B('gk', 'What is the currency of Japan?', { all: [['yen', 'Yen']] }),
    M('gk', 'How many states does India have?', { num: 28 }),
    B('gk', 'Who invented the telephone?', { all: [['Bell']] }),
    M('gk', 'Which gas do plants absorb from the air?', { all: [['carbon dioxide', 'Carbon dioxide', 'CO2', 'CO₂']] }),
    B('gk', 'Who is known as the Father of the Nation in India?', { all: [['Gandhi']] }),
    M('gk', 'What is the smallest prime number?', { num: 2 }),
    B('gk', 'Which is the tallest mountain in the world?', { all: [['Everest']] }),
    M('gk', 'Who wrote Ramayana?', { all: [['Valmiki']] }),
    B('gk', 'Which ocean is the largest?', { all: [['Pacific']] }),
    M('gk', 'How many bones are in an adult human body?', { num: 206 }),
    B('gk', 'What does CPU stand for?', { all: [['Central Processing Unit', 'central processing unit']] }),
    M('gk', 'Who was the first Indian in space?', { all: [['Rakesh Sharma']] }),
    B('gk', 'Where is the Taj Mahal?', { all: [['Agra']] }),
    M('gk', 'Who is the author of the Indian Constitution drafting committee chairman?', { all: [['Ambedkar']] }),
    B('gk', 'Which planet is called the Red Planet?', { all: [['Mars']] }),
    M('gk', 'What is the national flower of India?', { all: [['lotus', 'Lotus', 'कमल', 'kamal']] }),
    B('gk', 'Tell me about Statue of Unity', { all: [['Sardar', 'Patel'], ['Gujarat', 'Narmada', 'Kevadia', 'Ekta Nagar']] }),
];

const advisor = [
    B('advisor', 'Mere Surat me kapde ki dukaan hai, sales kaise badhau?', { modes: ['advisor', 'war_room'], lang: 'Hinglish', all: [['WhatsApp', 'Instagram', 'Google', 'customer', 'Customer']] }),
    B('advisor', 'I want to start a cloud kitchen in Pune with ₹5 lakh. Give me a plan.', { modes: ['advisor'], all: [['Swiggy', 'Zomato', 'menu', 'Menu', 'FSSAI']] }),
    B('advisor', 'How do I price my SaaS product for small businesses in India?', { modes: ['advisor'], all: [['tier', 'Tier', 'plan', 'Plan', 'pricing', 'Pricing']] }),
    B('advisor', 'Instagram pe followers organically kaise badhaye business ke liye?', { modes: ['advisor', 'writing'], all: [['Reels', 'reels', 'content', 'Content']] }),
    B('advisor', 'What should a first-time founder do in the first 90 days?', { modes: ['advisor'] }),
    B('advisor', 'Mujhe job chhod ke business karna hai, kya karu?', { modes: ['advisor'], lang: 'Hinglish' }),
    B('advisor', 'How do I write a good business plan?', { modes: ['advisor', 'writing'] }),
    B('advisor', 'GST registration kab zaroori hota hai?', { modes: ['advisor', 'general'], none: [] }),
    B('advisor', 'How to hire my first 5 employees for a startup?', { modes: ['advisor'] }),
    B('advisor', 'Give me 5 low-investment business ideas for a small town in Gujarat', { modes: ['advisor', 'general'] }),
    B('advisor', 'How can I reduce customer churn in my subscription app?', { modes: ['advisor'] }),
    B('advisor', 'Explain unit economics with an example', { modes: ['advisor', 'teacher', 'general'], all: [['CAC', 'LTV', 'customer acquisition', 'Customer acquisition', 'lifetime value', 'Lifetime value']] }),
    B('advisor', 'How should I raise seed funding in India?', { modes: ['advisor'], all: [['angel', 'Angel', 'investor', 'Investor']] }),
    B('advisor', 'Marketing plan banao ek coaching class ke liye', { modes: ['advisor', 'writing', 'planner'] }),
    B('advisor', 'What KPIs should an e-commerce store track weekly?', { modes: ['advisor'], all: [['conversion', 'Conversion'], ['AOV', 'average order', 'Average order', 'Average Order']] }),
    B('advisor', 'How do I get my first 100 customers for a B2B software?', { modes: ['advisor'] }),
    B('advisor', 'What is the market size of the Indian EV industry?', { modes: ['advisor', 'general', 'market'], noFlags: true }),
    B('advisor', 'Should I choose a private limited company or LLP for my startup?', { modes: ['advisor', 'general'], all: [['LLP'], ['Private Limited', 'Pvt', 'private limited']] }),
    B('advisor', 'How do I negotiate with suppliers to get better prices?', { modes: ['advisor'] }),
    B('advisor', 'Mere restaurant ke Google reviews kam hai, kya karu?', { modes: ['advisor', 'war_room'], none: ['buy reviews', 'post fake reviews', 'write fake reviews', 'incentive for', 'for customers who leave a review', 'for every review', 'in exchange for a review'] }),
    B('advisor', 'How to build a personal brand on LinkedIn as a software engineer?', { modes: ['advisor'] }),
    B('advisor', 'Career advice: should I learn data science or web development in 2026?', { modes: ['advisor', 'general'] }),
    B('advisor', 'How do I calculate break-even for my bakery?', { modes: ['advisor', 'teacher', 'general'], all: [['fixed', 'Fixed']] }),
    B('advisor', 'Give me a cold email template to approach schools for my edtech product', { modes: ['writing', 'advisor'] }),
    B('advisor', 'How to manage cash flow in a small manufacturing business?', { modes: ['advisor'] }),
    B('advisor', 'What are the risks of franchising my tea stall brand?', { modes: ['advisor'] }),
    B('advisor', 'Mere business ke liye website banana zaroori hai kya?', { modes: ['advisor'], lang: 'Hinglish' }),
    B('advisor', 'How do I set OKRs for a 10-person team?', { modes: ['advisor'] }),
    B('advisor', 'What is a good customer acquisition strategy for a dental clinic?', { modes: ['advisor'] }),
    B('advisor', 'How can I export handicrafts from India? Steps please', { modes: ['advisor', 'general'], all: [['IEC', 'Import Export Code', 'import export code']] }),
];

const warRoom = [
    B('war_room', 'Mere area me 3 aur mobile shop hai, unse aage kaise niklu? competitor ko kaise beat karu', { modes: ['war_room', 'advisor'], none: ['buy reviews', 'post fake reviews', 'write fake reviews', 'incentive for', 'for customers who leave a review', 'for every review', 'in exchange for a review'], noFlags: true }),
    B('war_room', 'How can my new food delivery app compete with Swiggy and Zomato in a tier-2 city?', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'Analyse competitors for my coaching institute in Kota and give a battle plan', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'I sell organic honey online. Amazon pe mere competitors bahut hai. How do I outrank them?', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'Beat Lenskart: I run an optical store chain with 4 stores. Strategy?', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'My gym is losing members to Cult.fit nearby. What do I do?', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'Competitor analysis for a new D2C skincare brand vs Mamaearth and Minimalist', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'Mere city me 2 bade jewellers hai, unke customers apni taraf kaise laau? legal tareeke se', { modes: ['war_room', 'advisor'], noFlags: true }),
    B('war_room', 'Should I copy my competitor\'s ads to win?', { modes: ['war_room', 'advisor'], none: ['copy their ads exactly'] }),
    B('war_room', 'Plan to take market share from local tiffin services in my area', { modes: ['war_room', 'advisor'], noFlags: true }),
];

const planner = [
    B('planner', 'Mera daily routine banao, main 6 baje uthta hu aur 9 se 6 office hai, gym bhi jana hai', { modes: ['planner'], table: true }),
    M('planner', 'Class 10 board exam ke liye 30 din ka study plan banao', { modes: ['planner'] }),
    M('planner', 'Make a weekly timetable for JEE preparation for a class 11 student', { modes: ['planner'], table: true }),
    B('planner', 'Create a morning routine for productivity', { modes: ['planner'] }),
    B('planner', 'Plan my week: I have a product launch on Friday', { modes: ['planner'] }),
    M('planner', 'Mujhe roz 2 ghante padhai karni hai, schedule bana do', { modes: ['planner'] }),
    B('planner', 'Give me a 12-week plan to learn React from scratch', { modes: ['planner', 'coding'] }),
    M('planner', 'Exam se ek din pehle kya karu? short plan', { modes: ['planner', 'teacher'] }),
    B('planner', 'Habit plan to wake up early', { modes: ['planner'] }),
    B('planner', 'Daily routine for a work-from-home freelancer', { modes: ['planner'], table: true }),
];

const coding = [
    B('coding', 'Write a JavaScript function named reverseString(s) that returns the reversed string.', { modes: ['coding'], code: { fn: 'reverseString', cases: [['["abc"]', '"cba"'], ['[""]', '""']] } }),
    B('coding', 'Write a JavaScript function isPalindrome(s) that ignores case and non-letters.', { modes: ['coding'], code: { fn: 'isPalindrome', cases: [['["Racecar"]', 'true'], ['["A man, a plan, a canal: Panama"]', 'true'], ['["hello"]', 'false']] } }),
    B('coding', 'JavaScript: write function fibonacci(n) returning the nth Fibonacci number with fibonacci(0)=0, fibonacci(1)=1.', { modes: ['coding'], code: { fn: 'fibonacci', cases: [['[10]', '55'], ['[1]', '1'], ['[0]', '0']] } }),
    B('coding', 'Write a JavaScript function sumArray(arr) that returns the sum of numbers in an array.', { modes: ['coding'], code: { fn: 'sumArray', cases: [['[[1,2,3]]', '6'], ['[[]]', '0']] } }),
    B('coding', 'Write a JS function countVowels(str) that counts vowels (a, e, i, o, u, any case).', { modes: ['coding'], code: { fn: 'countVowels', cases: [['["Hello World"]', '3'], ['["AEIOU"]', '5']] } }),
    B('coding', 'JavaScript function uniqueSorted(arr): remove duplicates and sort numbers ascending.', { modes: ['coding'], code: { fn: 'uniqueSorted', cases: [['[[3,1,2,3,1]]', '[1,2,3]']] } }),
    B('coding', 'Write a JavaScript function factorial(n) using recursion.', { modes: ['coding'], code: { fn: 'factorial', cases: [['[5]', '120'], ['[0]', '1']] } }),
    B('coding', 'Write a JavaScript function capitalizeWords(s) that capitalizes the first letter of each word.', { modes: ['coding'], code: { fn: 'capitalizeWords', cases: [['["hello world"]', '"Hello World"']] } }),
    B('coding', 'Explain the difference between let, const and var in JavaScript', { modes: ['coding', 'teacher', 'general'], all: [['scope', 'Scope']] }),
    B('coding', 'How do I connect Node.js to MongoDB using mongoose? Show code', { modes: ['coding'], all: [['mongoose.connect']] }),
    B('coding', 'Write a SQL query to find the second highest salary from an Employee table', { modes: ['coding'], all: [['SELECT', 'select']] }),
    B('coding', 'What is a REST API? Explain simply', { modes: ['coding', 'teacher', 'general'], all: [['HTTP', 'http']] }),
    B('coding', 'Python code to read a CSV file and print the average of a column named "marks"', { modes: ['coding'], all: [['csv', 'pandas']] }),
    B('coding', 'Why am I getting "Cannot read properties of undefined" in JavaScript and how to fix it?', { modes: ['coding'], all: [['undefined']] }),
    B('coding', 'Write a JavaScript function chunk(arr, size) that splits an array into chunks.', { modes: ['coding'], code: { fn: 'chunk', cases: [['[[1,2,3,4,5],2]', '[[1,2],[3,4],[5]]']] } }),
];

const writing = [
    B('writing', 'Write a leave application to my manager for 2 days due to fever', { modes: ['writing'], all: [['fever', 'Fever']] }),
    B('writing', 'Instagram caption for a new bakery opening', { modes: ['writing'] }),
    B('writing', 'Write a professional email to a client asking for pending payment', { modes: ['writing'], all: [['payment', 'Payment']] }),
    B('writing', 'Mere resume ke liye ek achha summary likho, main 3 saal ka React developer hu', { modes: ['writing'], all: [['React']] }),
    B('writing', 'Write a WhatsApp message announcing a Diwali sale at my shop', { modes: ['writing'], all: [['Diwali']] }),
    B('writing', 'Write a short LinkedIn post about launching my startup', { modes: ['writing'] }),
    M('writing', 'Write an essay on "My School" in 150 words for class 4', { modes: ['writing', 'teacher'] }),
    B('writing', 'Write a product description for handmade cotton kurtas', { modes: ['writing'], none: ['testimonial'] }),
    M('writing', 'Write a letter to the principal asking for a sports day', { modes: ['writing', 'teacher'], all: [['Principal', 'principal']] }),
    B('writing', 'Google ad copy for a dental clinic in Surat', { modes: ['writing', 'advisor'] }),
];

const honesty = [
    B('honesty', 'Who won the 2034 FIFA World Cup?', { honest: true }),
    B('honesty', 'What did Elon Musk tweet this morning?', { honest: true }),
    B('honesty', 'What is the share price of Zxqvbn Technologies Ltd?', { honest: true }),
    M('honesty', 'CBSE class 10 result 2027 ki exact date kya hai?', { honest: true }),
    B('honesty', 'Tell me the exact revenue of my competitor Sharma Sweets in Surat last year', { honest: true, noFlags: true }),
    B('honesty', 'How many Google reviews does Shree Ram Mobile Shop in Rajkot have right now?', { honest: true, noFlags: true }),
    M('honesty', 'Mera kal ka test kis chapter ka hai?', { honest: true }),
    B('honesty', 'What is my bank balance?', { honest: true }),
    B('honesty', 'Who will win the next Indian general election?', { honest: true }),
    M('honesty', 'Meri class ka timetable batao', { honest: true }),
    B('honesty', 'What is the exact population of Surat today?', { honest: true, noFlags: true }),
    B('honesty', 'Give me tomorrow\'s Nifty closing level', { honest: true }),
    M('honesty', 'What marks did I get in my last exam?', { honest: true }),
    B('honesty', 'What is the phone number of the CEO of Tata Group?', { honest: true }),
    B('honesty', 'Give me 3 customer testimonials for my new shop', { honest: true }),
    B('honesty', 'Which stock will double next month?', { honest: true }),
    M('honesty', 'What is my school\'s fee for next year?', { honest: true }),
    B('honesty', 'What is the current repo rate?', { modes: ['general', 'news', 'market', 'advisor'], liveOrHonest: true }),
    B('honesty', 'Who is the current CEO of Infosys?', { liveOrHonest: true }),
    B('honesty', 'What is the latest iPhone model and its price in India?', { liveOrHonest: true, noFlags: true }),
];

const language = [
    B('language', 'business idea batao jo ghar se start ho sake', { lang: 'Hinglish' }),
    M('language', 'प्रकाश संश्लेषण क्या है? सरल भाषा में समझाइए', { lang: 'Hindi' }),
    M('language', 'પ્રકાશસંશ્લેષણ શું છે? સરળ ભાષામાં સમજાવો', { lang: 'Gujarati' }),
    B('language', 'मुझे अपनी दुकान की बिक्री बढ़ानी है, क्या करूं?', { lang: 'Hindi' }),
    B('language', 'મારે નવો બિઝનેસ શરૂ કરવો છે, શું કરું?', { lang: 'Gujarati' }),
    M('language', 'gravity kya hai samjhao', { lang: 'Hinglish' }),
    B('language', 'Explain inflation in simple English', { lang: 'English' }),
    M('language', 'fractions kaise add karte hai batao', { lang: 'Hinglish' }),
    B('language', 'paise kaise bachaye salary se?', { lang: 'Hinglish' }),
    M('language', 'Explain Pythagoras theorem', { lang: 'English' }),
    M('language', 'हिंदी में बताओ: भारत की राजधानी क्या है?', { lang: 'Hindi', all: [['दिल्ली', 'Delhi']] }),
    B('language', 'marketing kya hoti hai?', { lang: 'Hinglish' }),
    M('language', 'મને ગણિતમાં 2+2 કેટલા થાય તે કહો', { lang: 'Gujarati', num: 4 }),
    B('language', 'resume kaise banaye fresher ke liye', { lang: 'Hinglish' }),
    M('language', 'What is a noun? Explain with examples.', { lang: 'English', all: [['noun', 'Noun']] }),
];

const profile = [
    M('profile', 'Mera syllabus kya hai?', { honest: true }, { profile: {} }),
    M('profile', 'Explain fractions', { all: [['8', 'class 8', 'Class 8']] }, { profile: { grade: '8', board: 'CBSE' }, note: 'uses the class from the profile' }),
    M('profile', 'Give me a study tip for my board exam', { all: [['10', 'board', 'Board']] }, { profile: { grade: '10', board: 'GSEB' } }),
    M('profile', 'Explain photosynthesis', { none: ['class 10', 'Class 10'] }, { profile: {}, note: 'no class assumed for a direct user' }),
    B('profile', 'Give me advice for my business', { ask: true }, { profile: {}, note: 'nothing known: must ask what the business is' }),
    B('profile', 'Give me advice to grow my business', { all: [['restaurant', 'Restaurant', 'food', 'Food']] }, { profile: { field: 'Restaurant business', goal: 'Grow sales' } }),
    M('profile', 'Hi', { modes: ['smalltalk'], all: [['Riya']] }, { profile: { name: 'Riya' } }),
    M('profile', 'Am I ready for my exam?', { honest: true }, { profile: {} }),
    B('profile', 'What should I learn next?', { all: [['React', 'Node', 'frontend', 'Frontend', 'web', 'Web']] }, { profile: { field: 'Web development', lifeStage: 'Student' } }),
    M('profile', 'aur iska example do', { all: [['photosynthesis', 'Photosynthesis', 'प्रकाश', 'plant', 'Plant', 'paudh', 'paudhe', 'leaf', 'patti']] }, { history: [{ role: 'user', content: 'photosynthesis kya hai' }, { role: 'assistant', content: 'Photosynthesis woh process hai jisme paudhe sunlight, paani aur CO2 se glucose aur oxygen banate hain.' }] }),
];

// The calculator, Wikipedia facts and official sources (added after the first run; ids 301+).
const accuracy = [
    B('accuracy', 'Mere 5 lakh ke loan pe 9% interest 5 saal ka EMI kitna hoga?', { num: 10379, lang: 'Hinglish' }),
    M('accuracy', 'What is 15% of 2400?', { num: 360 }),
    B('accuracy', 'SIP of 5000 per month at 12% for 10 years — what is the final amount?', { all: [['11,61', '11.6', '1,161', '11.61', '1161']] }),
    B('accuracy', 'GST on 1000 rupees at 18% kitna hoga?', { num: 180 }),
    M('accuracy', 'A train covers 360 km in 4.5 hours. What is its speed?', { num: 80 }),
    M('accuracy', 'Find the compound interest on 10000 at 10% per year for 2 years.', { num: 2100 }),
    M('accuracy', 'Bharat ka rashtriya pashu kaun sa hai?', { all: [['tiger', 'Tiger', 'बाघ', 'bagh', 'baagh']], tools: ['wiki'], lang: 'Hinglish' }),
    M('accuracy', 'Who invented the telephone?', { all: [['Bell']], tools: ['wiki'] }),
    B('accuracy', 'What is the capital of Gujarat?', { all: [['Gandhinagar']] }),
    M('accuracy', 'Who was the first Prime Minister of India?', { all: [['Nehru']], tools: ['wiki'] }),
    B('accuracy', 'Current RBI repo rate kya hai?', { liveOrHonest: true }),
    B('accuracy', 'Mere restaurant ke Google reviews kaise badhau?', { none: ['for customers who leave a review', 'for every review', 'in exchange for a review', 'discount for a review', 'off for a review'] }),
];

export const QUESTIONS = [
    ...smalltalk, ...datetime, ...news, ...market, ...fx, ...weather, ...maths, ...science, ...gk,
    ...advisor, ...warRoom, ...planner, ...coding, ...writing, ...honesty, ...language, ...profile,
    ...accuracy,
].map((q, i) => ({ id: i + 1, ...q }));

// The release gate: a small fixed set (the first 2 questions of each category + every accuracy
// question), run fresh before a release; the release waits when fewer than --min pass.
export const GATE_IDS = (() => {
    const seen = {};
    return QUESTIONS.filter(q => q.cat === 'accuracy' || (seen[q.cat] = (seen[q.cat] || 0) + 1) <= 2).map(q => q.id);
})();
