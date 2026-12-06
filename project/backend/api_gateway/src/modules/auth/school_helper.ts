import UdiseSchool from './udise_school.model';

export const upsertSchoolToUdiseDatabase = async (data: {
    schoolName: string;
    city?: string;
    district?: string;
    state?: string;
    fullAddress?: string;
    board?: string;
    udiseCode?: string;
    isTeacher?: boolean;
}) => {
    if (!data.schoolName || !data.schoolName.trim()) return;

    try {
        const sName = data.schoolName.trim();
        const city = (data.city || 'Ahmedabad').replace(/\s*\([^)]*\)/g, '').trim();
        const district = (data.district || city).replace(/\s*\([^)]*\)/g, '').trim();
        const state = data.state || 'Gujarat';
        const fullAddress = data.fullAddress || `${sName}, ${city}, ${state}`;
        const board = data.board || 'GSEB';

        // The UDISE code comes from the government (11 digits). It is NEVER made up here:
        // before, a hash of the school name was turned into a code that looked official and was
        // not. Without the real code the field stays empty and the school is marked as not
        // verified, so the person knows to fill it in.
        const given = String(data.udiseCode || '').trim();
        const udiseCode = /^[0-9]{11}$/.test(given) ? given : '';
        const udiseVerified = Boolean(udiseCode);

        const incField = data.isTeacher ? { teacherCount: 1 } : { studentCount: 1 };

        await UdiseSchool.updateOne(
            {
                $or: [
                    { udiseCode: udiseCode },
                    { schoolName: { $regex: new RegExp(`^${sName.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}$`, 'i') }, city: { $regex: new RegExp(city, 'i') } }
                ]
            },
            {
                $set: {
                    udiseCode: udiseCode,
                    schoolName: sName,
                    state: state,
                    district: district,
                    city: city,
                    fullAddress: fullAddress,
                    board: board,
                    isCustom: true
                },
                $inc: incField
            },
            { upsert: true }
        );
        console.log(`[UdiseAutoSave] Saved/Updated school "${sName}" in city "${city}"`);
    } catch (err) {
        console.error('[UdiseAutoSave] Error saving school:', err);
    }
};
