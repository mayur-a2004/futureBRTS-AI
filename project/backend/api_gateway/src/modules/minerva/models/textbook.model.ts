import mongoose, { Schema } from 'mongoose';

// Official textbooks the admin uploaded (NCERT, state boards). Only the text of each page is kept,
// with the book's official address, so Minerva can teach from the book and name the chapter and page.

const TextbookSchema = new Schema({
    title: { type: String, required: true, trim: true },
    board: { type: String, required: true, trim: true },       // NCERT, GSEB, CBSE, …
    classLevel: { type: String, required: true, trim: true },  // "1"…"12" or a level name
    subject: { type: String, required: true, trim: true },
    language: { type: String, required: true, trim: true },    // medium of the book
    chapterNumber: { type: Number },
    chapterName: { type: String, trim: true },
    firstPage: { type: Number, default: 1 },                   // book page number of the PDF's first page
    sourceUrl: { type: String, required: true, trim: true },   // the official page or PDF address
    pageCount: { type: Number, default: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    // a chapter PDF read from DIKSHA (no person uploaded it): where it came from
    source: { type: String, enum: ['UPLOAD', 'DIKSHA'], default: 'UPLOAD' },
    dikshaBookId: { type: String },
    dikshaUnitId: { type: String },
}, { timestamps: true, collection: 'textbooks' });

TextbookSchema.index({ classLevel: 1, subject: 1 });

const TextbookPageSchema = new Schema({
    bookId: { type: Schema.Types.ObjectId, ref: 'Textbook', required: true, index: true },
    classLevel: { type: String, required: true },
    subject: { type: String, required: true },
    page: { type: Number, required: true },                    // book page number
    text: { type: String, required: true },
}, { collection: 'textbook_pages' });

// "none": no English stemming or stop words, so Hindi and Gujarati pages are searched as written
TextbookPageSchema.index({ text: 'text' }, { default_language: 'none', name: 'page_text' });
TextbookPageSchema.index({ classLevel: 1 });

export const Textbook: mongoose.Model<any> = mongoose.models.Textbook || mongoose.model("Textbook", TextbookSchema);
export const TextbookPage: mongoose.Model<any> = mongoose.models.TextbookPage || mongoose.model("TextbookPage", TextbookPageSchema);
