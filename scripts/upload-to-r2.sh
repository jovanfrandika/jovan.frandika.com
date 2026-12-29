#!/bin/bash

# Configuration variables
RCLONE_REMOTE="r2_vitae"          # The name of your configured rclone remote for R2
R2_BUCKET="vitae" # The name of your R2 bucket
LOCAL_DIR="./static/threejs" # The local directory containing the .json.gz files

# Ensure the local directory exists
if [ ! -d "$LOCAL_DIR" ]; then
    echo "Error: Local directory $LOCAL_DIR not found."
    exit 1
fi

echo "Starting upload of .json.gz files to R2 bucket: $R2_BUCKET"

# Iterate over all .json.gz files in the local directory
for local_file_path in "$LOCAL_DIR"/*.json.gz; do
    if [ -f "$local_file_path" ]; then
        # Determine the destination object name by removing the .gz extension
        object_name=$(basename "$local_file_path" .gz)
        
        echo "Uploading $local_file_path as $object_name..."

        # Use rclone copy and specific flags to set metadata
        rclone copyto "$local_file_path" "$RCLONE_REMOTE:$R2_BUCKET/$object_name" \
            --header-upload "Content-Type: application/json" \
            --header-upload "Content-Encoding: gzip" \
            --header-upload "Cache-Control: no-transform" \
            --s3-no-check-bucket \
            -v
            
        if [ $? -eq 0 ]; then
            echo "Successfully uploaded $object_name"
        else
            echo "Failed to upload $object_name"
        fi
    fi
done

echo "Upload process complete."
