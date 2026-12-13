// Mock data shared by the three concepts (same as data/problems.json)
window.DATA = {
  goal: 50,
  problems: [
    [1,"Two Sum","Easy","2026-07-03"],[2,"Add Two Numbers","Medium","2026-07-09"],
    [3,"Longest Substring Without Repeating Characters","Medium","2026-07-21"],
    [6,"Zigzag Conversion","Medium","2026-08-10"],[7,"Reverse Integer","Medium","2026-08-14"],
    [9,"Palindrome Number","Easy","2026-08-20"],[11,"Container With Most Water","Medium","2026-09-04"],
    [20,"Valid Parentheses","Easy","2026-09-12"],[21,"Merge Two Sorted Lists","Easy","2026-09-25"],
    [42,"Trapping Rain Water","Hard","2026-10-18"],[70,"Climbing Stairs","Easy","2026-11-02"],
    [121,"Best Time to Buy and Sell Stock","Easy","2026-11-20"],[200,"Number of Islands","Medium","2026-12-05"],
  ].map(([number,title,difficulty,date])=>({number,title,difficulty,date})),
};
window.fmt = (iso) => { const [y,m,d] = iso.split("-").map(Number);
  return new Date(y,m-1,d).toLocaleDateString("en",{month:"short",day:"numeric"}); };
