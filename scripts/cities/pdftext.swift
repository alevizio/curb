// A PDF's text, page by page, with macOS PDFKit (the Buenos Aires build reads the City's paid block sides with it).
// Run: swift scripts/cities/pdftext.swift <file.pdf>
import Foundation
import PDFKit
let args = CommandLine.arguments
guard args.count > 1, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else { print("usage: pdftext <pdf>"); exit(1) }
for i in 0..<doc.pageCount { if let p = doc.page(at: i), let s = p.string { print("=== page \(i + 1)"); print(s) } }
