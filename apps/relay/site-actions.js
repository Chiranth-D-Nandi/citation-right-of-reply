export async function read_reprint() {
  return {
    reprint: true,
    notice: "A reprint used only to test propagation. Not a newsroom.",
    sentence: "In 462 press releases on health related science, 40% contained exaggerated advice.",
    sourceUrl: "https://doi.org/10.1136/bmj.g7015"
  };
}

export async function deliver_reply() {
  return {
    ok: false,
    reason: "This demonstration desk does not write to the network during an automated check.",
    field: "publish"
  };
}
