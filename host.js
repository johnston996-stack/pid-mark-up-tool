/* Lets the tool run on any web host: files are saved with an ordinary browser download, and nothing is sent anywhere. */
if (!window.claude) {
  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
  window.claude = { use: async n => n === 'downloads' ? downloads : null };
}
