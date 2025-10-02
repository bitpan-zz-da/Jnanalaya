
import os
import sys

def count_books_by_directory(start_path, exclude_path):
    """Counts books by directory, excluding a specific path."""
    book_counts = {}
    book_extensions = {".pdf", ".epub", ".djvu"}

    for root, dirs, files in os.walk(start_path, topdown=True):
        # Exclude the specified directory
        dirs[:] = [d for d in dirs if os.path.join(root, d) != exclude_path]

        count = 0
        for file in files:
            if any(file.lower().endswith(ext) for ext in book_extensions):
                count += 1
        
        if count > 0:
            book_counts[root] = count

    return book_counts

if __name__ == "__main__":
    start_directory = sys.argv[1] if len(sys.argv) > 1 else '.'
    exclude_directory = '/Users/shankara/UG/math'
    
    directory_counts = count_books_by_directory(start_directory, exclude_directory)
    
    # Sort by count in ascending order
    sorted_counts = sorted(directory_counts.items(), key=lambda item: item[1])

    total_count = sum(directory_counts.values())

    if sorted_counts:
        print("Directory-wise book counts (sorted by count):")
        for directory, count in sorted_counts:
            print(f"{directory}: {count}")
        print("-" * 30)
        print(f"Total books (excluding math directory): {total_count}")
    else:
        print("No books found in the specified directory (excluding the math directory).")
