export const yjsDocManager = {
  // Placeholder for Yjs document management
  getDoc: (docName: string) => ({ docName }),
  createDoc: (docName: string) => ({ docName, created: true }),
  deleteDoc: (docName: string) => ({ docName, deleted: true }),
};