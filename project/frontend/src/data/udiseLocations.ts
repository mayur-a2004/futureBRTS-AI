export interface UdiseSchoolInfo {
  schoolName: string;
  udiseCode: string;
  fullAddress: string;
  board: string;
  city?: string;
  state?: string;
}

export const INDIAN_STATES_WITH_DISTRICTS: Record<string, string[]> = {
  'Gujarat': [
    'Ahmedabad', 'Gandhinagar', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Anand', 'Jamnagar',
    'Junagadh', 'Kheda (Nadiad)', 'Mehsana', 'Morbi', 'Surendranagar', 'Bharuch', 'Navsari', 'Valsad (Vapi)',
    'Porbandar', 'Panchmahal (Godhra)', 'Patan', 'Banaskantha (Palanpur)', 'Sabarkantha (Himatnagar)',
    'Amreli', 'Dahod', 'Kutch (Bhuj)', 'Botad', 'Chhota Udepur', 'Devbhumi Dwarka', 'Gir Somnath',
    'Mahisagar', 'Narmada', 'Tapi', 'Aravalli', 'Dang'
  ],
  'Maharashtra': ['Mumbai', 'Pune', 'Nagpur', 'Thane', 'Nashik', 'Aurangabad', 'Solapur', 'Amravati', 'Kolhapur', 'Navi Mumbai', 'Sangli', 'Satara', 'Jalgaon'],
  'Rajasthan': ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner', 'Bhilwara', 'Alwar', 'Sikar', 'Bharatpur', 'Pali', 'Chittorgarh'],
  'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Noida', 'Ghaziabad', 'Prayagraj', 'Meerut', 'Bareilly', 'Aligarh', 'Gorakhpur', 'Mathura', 'Jhansi'],
  'Delhi': ['New Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi', 'Central Delhi', 'Dwarka', 'Rohini'],
  'Madhya Pradesh': ['Bhopal', 'Indore', 'Gwalior', 'Jabalpur', 'Ujjain', 'Sagar', 'Ratlam', 'Satna', 'Rewa', 'Dewas'],
  'Punjab': ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali', 'Pathankot', 'Hoshiarpur'],
  'Haryana': ['Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Rohtak', 'Hisar', 'Sonipat', 'Panchkula'],
  'Bihar': ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur', 'Purnia', 'Darbhanga', 'Begusarai', 'Arrah'],
  'West Bengal': ['Kolkata', 'Howrah', 'Durgapur', 'Siliguri', 'Asansol', 'Kharagpur', 'Haldia', 'Darjeeling'],
  'Karnataka': ['Bengaluru', 'Mysuru', 'Hubballi', 'Mangaluru', 'Belagavi', 'Davangere', 'Ballari', 'Shivamogga', 'Tumakuru'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tiruppur', 'Erode', 'Vellore', 'Tirunelveli'],
  'Telangana': ['Hyderabad', 'Warangal', 'Nizamabad', 'Karimnagar', 'Khammam', 'Mahbubnagar'],
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Nellore', 'Kurnool', 'Tirupati', 'Kakinada', 'Rajahmundry'],
  'Kerala': ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kollam', 'Kannur', 'Alappuzha', 'Palakkad'],
  'Odisha': ['Bhubaneswar', 'Cuttack', 'Rourkela', 'Berhampur', 'Sambalpur', 'Puri', 'Balasore'],
  'Chhattisgarh': ['Raipur', 'Bhilai', 'Bilaspur', 'Korba', 'Durg', 'Rajnandgaon'],
  'Jharkhand': ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro', 'Hazaribagh', 'Deoghar'],
  'Uttarakhand': ['Dehradun', 'Haridwar', 'Roorkee', 'Haldwani', 'Rudraprayag', 'Nainital', 'Rishikesh'],
  'Himachal Pradesh': ['Shimla', 'Dharamshala', 'Mandi', 'Solan', 'Kullu', 'Hamirpur'],
  'Jammu & Kashmir': ['Srinagar', 'Jammu', 'Anantnag', 'Baramulla', 'Udhampur', 'Kathua'],
  'Assam': ['Guwahati', 'Silchar', 'Dibrugarh', 'Jorhat', 'Nagaon', 'Tezpur'],
  'Goa': ['Panaji', 'Margao', 'Vasco da Gama', 'Mapusa', 'Ponda'],
  'Puducherry': ['Puducherry', 'Karaikal', 'Mahe', 'Yanam'],
  'Chandigarh': ['Chandigarh'],
  'Ladakh': ['Leh', 'Kargil']
};

export const ALL_INDIAN_STATES = Object.keys(INDIAN_STATES_WITH_DISTRICTS);

export function getDistrictsForState(stateName: string): string[] {
  if (!stateName) return [];
  const matchKey = Object.keys(INDIAN_STATES_WITH_DISTRICTS).find(
    k => k.toLowerCase() === stateName.trim().toLowerCase()
  );
  return matchKey ? INDIAN_STATES_WITH_DISTRICTS[matchKey] : [];
}

// 🏛️ 34+ ALL-INDIA BOARDS & EXAM COUNCILS (From Img 1)
export const ALL_BOARDS_LIST: string[] = [
  "CBSE (Central Board of Secondary Education)",
  "NCERT",
  "CISCE (ICSE / ISC Board)",
  "Gujarat (GSEB)",
  "Maharashtra (MSBSHSE)",
  "Rajasthan (RBSE)",
  "Uttar Pradesh (UPMSP)",
  "Madhya Pradesh (MPBSE)",
  "Bihar (BSEB)",
  "West Bengal (WBBSE)",
  "Karnataka (KSEEB)",
  "Tamil Nadu (TNBSE)",
  "Punjab (PSEB)",
  "Andhra Pradesh (BSEAP)",
  "Arunachal Pradesh (CBSE)",
  "Assam (ASSEB)",
  "Chhattisgarh (CGBSE)",
  "Goa (GBSHSE)",
  "Haryana (HBSE)",
  "Himachal Pradesh (HPBOSE)",
  "Jharkhand (JAC)",
  "Kerala (KBPE)",
  "Odisha (CHSE)",
  "Telangana (TSBIE)",
  "Uttarakhand (UBSE)",
  "NTA JEE Main (Engineering Entrance)",
  "IIT JEE Advanced",
  "NTA NEET (UG Medical Entrance)",
  "GUJCET (Gujarat Common Entrance Test)",
  "KCET (Karnataka Common Entrance Test)",
  "MHT-CET (Maharashtra CET)",
  "WBJEE (West Bengal JEE)",
  "AP ICET (Andhra Pradesh Integrated CET)",
  "TS ICET (Telangana Integrated CET)",
  "NIOS (National Institute of Open Schooling)",
  "IB (International Baccalaureate)",
  "Cambridge Assessment International Education"
];

// 📚 ALL STANDARDS, HIGHER ED & COURSES (From Img 2 & 3)
export const ALL_STANDARDS_LIST: string[] = [
  "Class 1", "Class 2", "Class 3", "Class 4", "Class 5",
  "Class 6", "Class 7", "Class 8", "Class 9", "Class 10",
  "Class 11 Science (Group A)", "Class 11 Science (Group B)", "Class 11 Commerce", "Class 11 Arts",
  "Class 12 Science (Group A)", "Class 12 Science (Group B)", "Class 12 Commerce", "Class 12 Arts",
  "Science (PCM) Stream", "Science (PCB) Stream", "Commerce Stream", "Arts & Humanities Stream",
  "Diploma & ITI Skill Courses",
  "Undergraduate Courses",
  "Postgraduate Courses",
  "Doctoral & Research",
  "Emerging Technology Specializations",
  "Health Sciences Specializations",
  "Law, Policy & Governance",
  "Creative Media & Design",
  "Agriculture & Environment",
  "Aviation & Maritime",
  "Finance Advanced",
  "Education & Teaching",
  "Competitive Exams Paths",
  "Professional Certifications",
  "JEE Exam", "NEET Exam", "UPSC / GPSC Govt Exams", "Banking Exams"
];

// 🗣️ ALL MEDIUMS OF INSTRUCTION (From Img 4)
export const ALL_MEDIUMS_LIST: string[] = [
  "English (English)",
  "Hinglish (Mix)",
  "Hindi (हिंदी)",
  "Gujarati (ગુજરાતી)",
  "Marathi (मराठी)",
  "Bengali (বাংলা)",
  "Tamil (தமிழ்)",
  "Telugu (తెలుగు)",
  "Kannada (ಕನ್ನಡ)",
  "Malayalam (മലയാളം)",
  "Punjabi (ਪੰਜਾਬੀ)",
  "Urdu (اردو)"
];

// 🔤 ALL SECTIONS (Sec A to Sec Z)
export const ALL_SECTIONS_LIST: string[] = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

// 🔬 ALL SUBJECTS LIST
export const ALL_SUBJECTS_LIST: string[] = [
  "Mathematics", "Physics", "Chemistry", "Biology", "Computer Science", "Information Technology",
  "Accountancy", "Business Studies", "Economics", "Statistics", "Political Science", "History",
  "Geography", "Sociology", "Psychology", "Philosophy", "English Literature", "Hindi Literature",
  "Gujarati Literature", "Sanskrit", "Environmental Studies (EVS)", "General Science", "Social Studies",
  "Physical Education", "Fine Arts & Drawing", "Music & Performing Arts", "Entrepreneurship",
  "Legal Studies", "Mechanical Engineering", "Civil Engineering", "Electrical Engineering",
  "Electronics & Communication", "Data Science & AI", "Cyber Security", "Biotechnology"
];

// 📐 STREAM-AWARE CANONICAL CLASS ID BUILDER
export function buildCanonicalClassId(standard: string, section: string = 'A', stream?: string): string {
  const stdNum = (standard || '').toString().match(/\d+/)?.[0] || '10';
  const secStr = (section || 'A').toString().trim().toUpperCase();

  let cleanStream = '';
  if (stdNum === '11' || stdNum === '12') {
    const rawStrm = (stream || '').toString().trim();
    if (rawStrm.toLowerCase().includes('commerce')) cleanStream = 'Commerce';
    else if (rawStrm.toLowerCase().includes('pcb') || rawStrm.toLowerCase().includes('group b') || rawStrm.toLowerCase().includes('biology')) cleanStream = 'Science (PCB)';
    else if (rawStrm.toLowerCase().includes('pcm') || rawStrm.toLowerCase().includes('group a') || rawStrm.toLowerCase().includes('science')) cleanStream = 'Science (PCM)';
    else if (rawStrm.toLowerCase().includes('arts') || rawStrm.toLowerCase().includes('humanities')) cleanStream = 'Arts';
  }

  if (cleanStream) {
    return `${stdNum} ${cleanStream}-${secStr}`;
  }
  return `${stdNum}-${secStr}`;
}

export function parseCanonicalClassId(classId: string): { standard: string; section: string; stream: string } {
  if (!classId) return { standard: '10', section: 'A', stream: '' };

  const stdMatch = classId.match(/\d+/);
  const standard = stdMatch ? stdMatch[0] : '10';

  let section = 'A';
  const secMatch = classId.match(/[-_\s]+([A-Z])$/i) || classId.match(/(?:sec|section)[-_\s]*([A-Z])/i);
  if (secMatch) section = secMatch[1].toUpperCase();

  let stream = '';
  const upper = classId.toUpperCase();
  if (upper.includes('COMMERCE')) stream = 'Commerce';
  else if (upper.includes('PCB')) stream = 'Science (PCB)';
  else if (upper.includes('PCM') || upper.includes('SCIENCE')) stream = 'Science (PCM)';
  else if (upper.includes('ARTS')) stream = 'Arts';

  return { standard, section, stream };
}


