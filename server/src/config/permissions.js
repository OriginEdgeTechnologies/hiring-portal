// Role-based access control: each role maps to a list of permissions.
// Routes ask for a permission (never a role), so adding a role later is a one-line change.
export const PERMS = {
  admin: [
    'tests.manage',
    'questions.manage',
    'users.manage',
    'candidates.invite',
    'results.view_all',
    'emails.view',
  ],
  interviewer: ['results.view_assigned', 'results.review'],
  candidate: ['test.take_own'],
};

export const ROLES = Object.keys(PERMS);
export const ROLE_LABEL = { admin: 'Company admin', interviewer: 'Interviewer', candidate: 'Candidate' };
export const JOB_ROLES = ['Backend Developer', 'Frontend', 'HR Recruiter', 'Mobile App', 'BDE', 'BA', 'Digital Marketing'];

export const can = (user, perm) => !!user && (PERMS[user.role] || []).includes(perm);
