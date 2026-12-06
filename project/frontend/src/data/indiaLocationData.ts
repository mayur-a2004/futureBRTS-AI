export interface SchoolItem {
    name: string;
    address: string;
    pincode: string;
}

export const INDIA_STATES_CITIES_MAP: Record<string, string[]> = {
    'Gujarat': [
        'Gandhinagar', 'Ahmedabad', 'Surat', 'Rajkot', 'Vadodara', 'Bhavnagar', 'Jamnagar',
        'Anand', 'Junagadh', 'Navsari', 'Valsad', 'Morbi', 'Mehsana', 'Bhuj', 'Nadiad',
        'Vapi', 'Bharuch', 'Godhra', 'Porbandar', 'Patan', 'Amreli', 'Palanpur'
    ],
    'Maharashtra': [
        'Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Chhatrapati Sambhajinagar (Aurangabad)',
        'Solapur', 'Amravati', 'Kolhapur', 'Navi Mumbai', 'Jalgaon', 'Akola', 'Latur', 'Dhule', 'Ahmednagar'
    ],
    'Rajasthan': [
        'Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner', 'Bhilwara', 'Alwar', 'Sikar', 'Chittorgarh', 'Pali'
    ],
    'Delhi (NCT)': [
        'New Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi', 'Central Delhi', 'Dwarka', 'Rohini'
    ],
    'Uttar Pradesh': [
        'Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Noida', 'Greater Noida', 'Ghaziabad', 'Prayagraj (Allahabad)',
        'Meerut', 'Aligarh', 'Bareilly', 'Gorakhpur', 'Mathura', 'Jhansi', 'Ayodhya'
    ],
    'Madhya Pradesh': [
        'Bhopal', 'Indore', 'Gwalior', 'Jabalpur', 'Ujjain', 'Sagar', 'Satna', 'Rewa', 'Ratlam'
    ],
    'Karnataka': [
        'Bengaluru (Bangalore)', 'Mysuru (Mysore)', 'Hubballi-Dharwad', 'Mangaluru (Mangalore)', 'Belagavi', 'Davanagere', 'Ballari', 'Tumakuru', 'Shivamogga'
    ],
    'Tamil Nadu': [
        'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tiruppur', 'Erode', 'Vellore', 'Thanjavur', 'Tuticorin'
    ],
    'West Bengal': [
        'Kolkata', 'Howrah', 'Durgapur', 'Asansol', 'Siliguri', 'Bardhaman', 'Malda', 'Kharagpur', 'Haldia'
    ],
    'Punjab': [
        'Chandigarh', 'Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali (SAS Nagar)', 'Pathankot', 'Hoshiarpur'
    ],
    'Haryana': [
        'Gurugram (Gurgaon)', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Rohtak', 'Hisar', 'Sonipat', 'Panchkula'
    ],
    'Bihar': [
        'Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur', 'Purnia', 'Darbhanga', 'Bihar Sharif', 'Arrah', 'Begusarai'
    ],
    'Kerala': [
        'Thiruvananthapuram', 'Kochi (Cochin)', 'Kozhikode (Calicut)', 'Thrissur', 'Kollam', 'Kannur', 'Alappuzha', 'Kottayam'
    ],
    'Andhra Pradesh': [
        'Visakhapatnam', 'Vijayawada', 'Guntur', 'Tirupati', 'Nellore', 'Kakinada', 'Kurnool', 'Rajahmundry', 'Anantapur'
    ],
    'Telangana': [
        'Hyderabad', 'Warangal', 'Nizamabad', 'Karimnagar', 'Khammam', 'Ramagundam', 'Secunderabad'
    ],
    'Assam': [
        'Guwahati', 'Silchar', 'Dibrugarh', 'Jorhat', 'Nagaon', 'Tinsukia', 'Tezpur'
    ],
    'Odisha': [
        'Bhubaneswar', 'Cuttack', 'Rourkela', 'Berhampur', 'Sambalpur', 'Puri', 'Balasore'
    ],
    'Chhattisgarh': [
        'Raipur', 'Bhilai', 'Bilaspur', 'Korba', 'Durg', 'Rajnandgaon'
    ],
    'Jharkhand': [
        'Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro Steel City', 'Hazaribagh', 'Deoghar'
    ],
    'Uttarakhand': [
        'Dehradun', 'Haridwar', 'Roorkee', 'Haldwani', 'Rishikesh', 'Nainital'
    ],
    'Himachal Pradesh': [
        'Shimla', 'Dharamshala', 'Mandi', 'Solan', 'Kullu', 'Hamirpur'
    ],
    'Jammu & Kashmir': [
        'Srinagar', 'Jammu', 'Anantnag', 'Baramulla', 'Udhampur'
    ],
    'Goa': [
        'Panaji', 'Margao', 'Vasco da Gama', 'Mapusa', 'Ponda'
    ],
    'Chandigarh (UT)': [
        'Chandigarh Sector 1-15', 'Chandigarh Sector 16-30', 'Chandigarh Sector 31-45', 'Chandigarh Sector 46-60'
    ],
    'Puducherry': [
        'Puducherry Town', 'Karaikal', 'Mahe', 'Yanam'
    ],
    'Tripura': ['Agartala', 'Udaipur', 'Dharmanagar'],
    'Meghalaya': ['Shillong', 'Tura', 'Jowai'],
    'Manipur': ['Imphal', 'Churachandpur', 'Thoubal'],
    'Nagaland': ['Kohima', 'Dimapur', 'Mokokchung'],
    'Goa & UTs / Other': ['Other City']
};
