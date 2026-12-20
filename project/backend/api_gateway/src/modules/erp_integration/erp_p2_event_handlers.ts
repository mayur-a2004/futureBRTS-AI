import User from '../auth/user.model';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import { erpOutboxService } from './erp_outbox.service';
import { curriculumSyncService } from '../minerva/services/curriculum_sync.service';
import { homeworkCheckerService } from '../minerva/services/homework_checker.service';

/**
 * P2 Event Handlers (ERP -> BRTS)
 * Handles events sent by ERP in P2 phase:
 * - student.class_changed
 * - profile.updated
 * - parent.link_changed
 * - school.renamed
 * - user.deleted
 * - homework.ai_check_requested
 */

export async function handleStudentClassChanged(event: any): Promise<void> {
    const { permanentBrtsId, schoolId, data } = event;
    const { old: oldClass, new: newClass, academicYear } = data;

    try {
        const user = await User.findOne({ permanentBrtsId });
        if (!user) {
            console.log(`[P2 Event] User not found for class change: ${permanentBrtsId}`);
            return;
        }

        // Update user's ERP class/section info
        user.erpTokens = user.erpTokens || {};
        user.erpTokens.erpClassId = newClass.classId;
        user.erpTokens.erpSectionId = newClass.sectionId;
        user.erpTokens.erpTrackId = newClass.trackId;
        user.erpTokens.gradeNumber = newClass.gradeNumber;
        user.grade = newClass.gradeNumber?.toString();

        // Update board/medium if changed
        if (newClass.board) user.board = newClass.board;
        if (newClass.medium) user.medium = newClass.medium;

        await user.save();

        // If curriculum sync is needed for new class, trigger it
        if (user.board && user.medium && user.grade && user.erpTokens.erpTrackId) {
            // Curriculum will be synced on demand via getCurriculum
        }

        console.log(`[P2 Event] Class changed for ${permanentBrtsId}: ${oldClass.classId} -> ${newClass.classId}`);
    } catch (error: any) {
        console.error('[P2 Event] student.class_changed error:', error.message);
    }
}

export async function handleProfileUpdated(event: any): Promise<void> {
    const { permanentBrtsId, schoolId, data } = event;
    const { fields } = data; // Array of field names that changed

    try {
        const user = await User.findOne({ permanentBrtsId });
        if (!user) {
            console.log(`[P2 Event] User not found for profile update: ${permanentBrtsId}`);
            return;
        }

        // Re-fetch profile from ERP /me/profile
        const { createERPMeClient } = await import('./erp_me_api.service');
        const erpClient = await createERPMeClient(user._id.toString());

        if (erpClient) {
            const profileResponse = await erpClient.getProfile();
            if (profileResponse.success && profileResponse.data) {
                const profile = profileResponse.data;

                // Update fields that changed
                if (fields.includes('fullName')) {
                    user.firstName = profile.identity?.fullName?.split(' ')[0] || user.firstName;
                    user.lastName = profile.identity?.fullName?.split(' ').slice(1).join(' ') || user.lastName;
                }
                if (fields.includes('languagePreference')) {
                    user.languagePreference = profile.identity?.languagePreference || user.languagePreference;
                }
                if (fields.includes('ageBand')) {
                    // Age band affects consent requirements
                }

                await user.save();
            }
        }

        console.log(`[P2 Event] Profile updated for ${permanentBrtsId}: ${fields.join(', ')}`);
    } catch (error: any) {
        console.error('[P2 Event] profile.updated error:', error.message);
    }
}

export async function handleParentLinkChanged(event: any): Promise<void> {
    const { permanentBrtsId, schoolId, data } = event;
    const { studentId, linked } = data;

    try {
        // Find parent by their permanentBrtsId
        const parent = await User.findOne({ permanentBrtsId });
        if (!parent) {
            console.log(`[P2 Event] Parent not found: ${permanentBrtsId}`);
            return;
        }

        // Find child by studentId
        const child = await User.findOne({ 'erpTokens.studentId': studentId });
        if (!child) {
            console.log(`[P2 Event] Child not found for studentId: ${studentId}`);
            return;
        }

        if (linked) {
            // Add child to parent's linkedStudents
            parent.linkedStudents = parent.linkedStudents || [];
            const exists = parent.linkedStudents.some((s: any) => s.studentId === studentId);
            if (!exists) {
                parent.linkedStudents.push({
                    studentId,
                    permanentBrtsId: child.permanentBrtsId,
                    erpSchoolId: child.tenantOrgId
                });
                await parent.save();
            }
        } else {
            // Remove child from parent's linkedStudents
            parent.linkedStudents = parent.linkedStudents?.filter((s: any) => s.studentId !== studentId) || [];
            await parent.save();
        }

        console.log(`[P2 Event] Parent link ${linked ? 'added' : 'removed'} for ${permanentBrtsId} <-> ${studentId}`);
    } catch (error: any) {
        console.error('[P2 Event] parent.link_changed error:', error.message);
    }
}

export async function handleSchoolRenamed(event: any): Promise<void> {
    const { schoolId, data } = event;
    const { schoolName } = data;

    try {
        // Update all users in this school
        await User.updateMany(
            { tenantOrgId: schoolId },
            { schoolName }
        );

        console.log(`[P2 Event] School renamed: ${schoolId} -> ${schoolName}`);
    } catch (error: any) {
        console.error('[P2 Event] school.renamed error:', error.message);
    }
}

export async function handleUserDeleted(event: any): Promise<void> {
    const { permanentBrtsId, schoolId } = event;

    try {
        const user = await User.findOne({ permanentBrtsId });
        if (!user) {
            console.log(`[P2 Event] User not found for deletion: ${permanentBrtsId}`);
            return;
        }

        // This is alias for erasure.requested (per contract 9.3)
        // Mark for deletion per GDPR/DPDP
        user.erasureRequestedAt = new Date();
        user.status = 'pending_erasure';
        await user.save();

        console.log(`[P2 Event] User marked for erasure: ${permanentBrtsId}`);
    } catch (error: any) {
        console.error('[P2 Event] user.deleted error:', error.message);
    }
}

export async function handleHomeworkAICheckRequested(event: any): Promise<void> {
    const { schoolId, data } = event;
    const { assignmentId, submissionIds, requestedBy } = data;

    try {
        console.log(`[P2 Event] AI check requested for assignment ${assignmentId} by ${requestedBy}`);

        // Get the assignment details and marking key from ERP
        const { createERPClientCredentialsClient } = await import('./erp_me_api.service');
        const client = await createERPClientCredentialsClient();

        // Get marking key (answer key, rubric, key files)
        // Note: marking endpoint requires submissionId, so we'll check each submission
        for (const submissionId of submissionIds) {
            try {
                // Get marking key for this submission
                const markingResponse = await client.getMarkingKey(
                    assignmentId,
                    submissionId,
                    process.env.ERP_SSO_CLIENT_ID || process.env.ERP_CLIENT_ID || '',
                    process.env.ERP_SSO_CLIENT_SECRET || process.env.ERP_CLIENT_SECRET || ''
                );

                if (!markingResponse.success || !markingResponse.data) {
                    console.log(`[P2 Event] No marking key for submission ${submissionId}`);
                    continue;
                }

                const markingData = markingResponse.data;

                // Get submission files from ERP homework
                const homeworkResponse = await client.getHomework('all');
                if (!homeworkResponse.success) continue;

                const assignment = homeworkResponse.data.find((h: any) => h.assignmentId === assignmentId);
                if (!assignment) continue;

                const submission = assignment.mySubmission;
                if (!submission || submission.submissionId !== submissionId) continue;

                // Find the student
                const studentUser = await User.findOne({ 'erpTokens.studentId': submission.studentId });
                if (!studentUser || !studentUser.permanentBrtsId) continue;

                // Check consent
                if (studentUser.consentState !== 'GIVEN') continue;

                // Find the first image file for the homework checker (requires imageUrl)
                const imageFile = submission.files?.find((f: any) => f.kind === 'image');
                const imageUrl = imageFile?.url || submission.files?.[0]?.url || '';

                if (!imageUrl) {
                    console.log(`[P2 Event] No image file for submission ${submissionId}, skipping AI check`);
                    continue;
                }

                // Build submission data for homework checker
                const submissionData = {
                    studentId: studentUser._id.toString(),
                    imageUrl,
                    subject: assignment.subjectName,
                    chapter: assignment.chapterTitle,
                    topic: '', // Would need to extract from assignment
                    board: studentUser.board || '',
                    medium: studentUser.medium || '',
                    class: studentUser.grade || '',
                    language: studentUser.languagePreference || 'english',
                    assignedBy: requestedBy,
                    assignmentId,
                    metadata: {
                        maxMarks: markingData.maxMarks
                    }
                };

                // Run homework checker
                const result = await homeworkCheckerService.gradeNotebookImage(submissionData);

                // Send HOMEWORK_AI_CHECK result to ERP
                await erpOutboxService.queueResults([{
                    idempotencyKey: `hw_ai_check_${assignmentId}_${submissionId}`,
                    schemaVersion: 1,
                    kind: 'HOMEWORK_AI_CHECK',
                    permanentBrtsId: studentUser.permanentBrtsId,
                    schoolId,
                    occurredAt: new Date().toISOString(),
                    data: {
                        assignmentId,
                        submissionId,
                        status: result.status === 'GRADED' ? 'CHECKED' :
                                result.status === 'UNREADABLE' ? 'UNREADABLE' :
                                result.status === 'PENDING_CALIBRATION' ? 'AI_CHECK_NOT_ALLOWED' : 'NOT_SUPPORTED',
                        aiScore: result.status === 'GRADED' ? result.overallScore : null,
                        maxMarks: markingData.maxMarks,
                        aiFeedbackSummary: result.aiSummary,
                        breakdown: result.stepByStepFeedback?.map(s => ({
                            criterion: s.stepType,
                            aiMarks: s.marksAwarded,
                            maxMarks: s.maxMarks,
                            comment: s.feedback
                        })),
                        aiConfidenceScore: result.aiConfidence,
                        checkedAt: result.gradedAt.toISOString(),
                        model: 'BRTS_HOMEWORK_CHECKER_v1',
                        calibration: false
                    }
                }]);

            } catch (err: any) {
                console.error(`[P2 Event] Error processing submission ${submissionId}:`, err.message);
            }
        }

        console.log(`[P2 Event] AI check completed for ${submissionIds.length} submissions`);
    } catch (error: any) {
        console.error('[P2 Event] homework.ai_check_requested error:', error.message);
    }
}

/**
 * Main P2 event router
 */
export async function handleP2Event(event: any): Promise<void> {
    switch (event.type) {
        case 'student.class_changed':
            await handleStudentClassChanged(event);
            break;
        case 'profile.updated':
            await handleProfileUpdated(event);
            break;
        case 'parent.link_changed':
            await handleParentLinkChanged(event);
            break;
        case 'school.renamed':
            await handleSchoolRenamed(event);
            break;
        case 'user.deleted':
            await handleUserDeleted(event);
            break;
        case 'homework.ai_check_requested':
            await handleHomeworkAICheckRequested(event);
            break;
        default:
            console.log(`[P2 Event] Unknown event type: ${event.type}`);
    }
}