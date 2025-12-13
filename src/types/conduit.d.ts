type FolderPickerResponse = { path: string } | null;

declare global {
  interface Window {
    conduit: {
      pickFolder: () => Promise<FolderPickerResponse>;
    };
  }
}

export {};
