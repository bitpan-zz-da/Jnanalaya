
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const crypto = require('crypto');

const booksDirectory = path.join(__dirname, '..');
const bookExtensions = ['.pdf', '.epub', '.djvu'];
const metadataPath = path.join(__dirname, 'metadata.json');
const thumbnailDir = path.join(__dirname, 'public', 'thumbnails');

function normalizeCategoryName(name) {
    if (name.toUpperCase() === 'AMS') return 'AMS';
    return name.replace(/[_-]/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
}

function parseBookInfoFromFilename(filename) {
    const titleAndAuthor = path.basename(filename, path.extname(filename));
    const parts = titleAndAuthor.split(/ - | by /i);
    let title = titleAndAuthor; let author = 'Unknown Author';
    if (parts.length > 1) { author = parts[0]; title = parts.slice(1).join(' - '); }
    return { title, author };
}

async function generateMetadata() {
    const allBooksMetadata = [];

    async function findBooks(directory) {
        const files = fs.readdirSync(directory);
        for (const file of files) {
            const filePath = path.join(directory, file);
            if (filePath.includes('local-library')) continue;
            const stat = fs.statSync(filePath);
            if (stat.isDirectory()) {
                await findBooks(filePath);
            } else if (bookExtensions.includes(path.extname(file).toLowerCase())) {
                let title, author;
                const fileExtension = path.extname(file).toLowerCase();

                if (fileExtension === '.pdf') {
                    try {
                        const dataBuffer = fs.readFileSync(filePath);
                        const pdf = await pdfParse(dataBuffer);
                        title = pdf.info.Title || parseBookInfoFromFilename(file).title;
                        author = pdf.info.Author || parseBookInfoFromFilename(file).author;
                    } catch (err) {
                        console.error(`Error parsing PDF metadata for ${filePath}: ${err.message}`);
                        ({ title, author } = parseBookInfoFromFilename(file));
                    }
                } else {
                    ({ title, author } = parseBookInfoFromFilename(file));
                }

                const hash = crypto.createHash('md5').update(filePath).digest('hex');
                const thumbnailUrl = `/thumbnails/${hash}.png`; // Placeholder, actual generation is separate

                allBooksMetadata.push({
                    title,
                    author,
                    path: filePath,
                    category: normalizeCategoryName(path.basename(directory)),
                    extension: fileExtension,
                    thumbnail: thumbnailUrl, // This will be checked for existence by the server
                    isFavorite: false // Placeholder, will be updated by server from favorites.json
                });
            }
        }
    }

    console.log('Scanning for books and extracting metadata...');
    await findBooks(booksDirectory);
    fs.writeFileSync(metadataPath, JSON.stringify(allBooksMetadata, null, 2));
    console.log(`Metadata generated and saved to ${metadataPath}`);
}

generateMetadata();
