
// Runs inside the staged Master bootstrap closure.
async function advanceIdentityOwnerToken(password) {
  const activeCloud = cloud;
  const user = activeCloud?.authentication?.currentUser;
  if (!advanceIdentityOwnerToken.available()) throw Error('Owner sign-in required');
  if (typeof password !== 'string' || !password) throw Error('Owner password required');
  await activeCloud.auth.reauthenticateWithCredential(user,
    activeCloud.auth.EmailAuthProvider.credential(user.email, password));
  if (cloud !== activeCloud || activeCloud.authentication.currentUser !== user ||
      !advanceIdentityOwnerToken.available()) throw Error('Owner session changed');
  return activeCloud.auth.getIdToken(user, true);
}
advanceIdentityOwnerToken.available = () => mode === 'owner' &&
  cloud?.authentication?.currentUser?.uid === OWNER_UID &&
  Boolean(cloud.authentication.currentUser.email);
window.AdvanceIdentityOwnerToken = advanceIdentityOwnerToken;
