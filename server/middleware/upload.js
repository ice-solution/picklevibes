const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

// 確保上傳目錄存在
const ensureUploadDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

// 通用 multer 配置
const createUploadConfig = (destination, filenamePrefix) => {
  const storage = multer.diskStorage({
    destination: function (req, file, cb) {
      const uploadDir = path.join(__dirname, '../../uploads', destination);
      ensureUploadDir(uploadDir);
      cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
      // 生成唯一文件名：前綴 + 時間戳 + 隨機數 + .jpg
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      cb(null, `${filenamePrefix}-${uniqueSuffix}.jpg`);
    }
  });

  return multer({
    storage: storage,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB 限制
    },
    fileFilter: function (req, file, cb) {
      // 檢查文件類型
      const allowedTypes = /jpeg|jpg|png|webp/;
      const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
      const mimetype = allowedTypes.test(file.mimetype);

      if (mimetype && extname) {
        return cb(null, true);
      } else {
        cb(new Error('只允許上傳 JPEG、JPG、PNG、WEBP 格式的圖片'));
      }
    }
  });
};

// 圖片處理中間件 - 統一轉換為 JPG 並調整尺寸（支持單個或多個文件）
const processImage = (targetWidth, targetHeight) => {
  return async (req, res, next) => {
    try {
      const files = req.files || (req.file ? [req.file] : []);
      
      if (files.length === 0) {
        return next();
      }

      // 處理所有文件
      for (const file of files) {
        const inputPath = file.path;
        const inputExt = path.extname(inputPath).toLowerCase();
        const outputPath = inputPath.replace(/\.[^/.]+$/, '.jpg'); // 替換擴展名為 .jpg
        
        // 如果原文件已經是 JPG，創建臨時文件
        let tempPath = inputPath;
        if (inputExt === '.jpg' || inputExt === '.jpeg') {
          tempPath = inputPath.replace(/\.(jpg|jpeg)$/i, '_temp.jpg');
          fs.renameSync(inputPath, tempPath);
        }
        
        // 使用 sharp 處理圖片
        await sharp(tempPath)
          .resize(targetWidth, targetHeight, {
            fit: 'cover', // 保持比例，裁剪多餘部分
            position: 'center' // 從中心裁剪
          })
          .jpeg({ 
            quality: 85,
            progressive: true 
          })
          .toFile(outputPath);
        
        // 刪除臨時文件
        if (tempPath !== outputPath) {
          fs.unlinkSync(tempPath);
        }
        
        // 更新文件路徑
        file.path = outputPath;
        file.filename = path.basename(outputPath);
      }
      
      next();
    } catch (error) {
      console.error('圖片處理錯誤:', error);
      res.status(500).json({ 
        success: false, 
        message: '圖片處理失敗',
        error: error.message 
      });
    }
  };
};

// 店鋪 Logo 上傳（保留比例，最長邊 512px）
const storeLogoUpload = createUploadConfig('stores', 'store-logo');
const processStoreLogo = async (req, res, next) => {
  try {
    if (!req.file) return next();

    const inputPath = req.file.path;
    const inputExt = path.extname(inputPath).toLowerCase();
    const outputPath = inputPath.replace(/\.[^/.]+$/, '.jpg');

    let tempPath = inputPath;
    if (inputExt === '.jpg' || inputExt === '.jpeg') {
      tempPath = inputPath.replace(/\.(jpg|jpeg)$/i, '_temp.jpg');
      fs.renameSync(inputPath, tempPath);
    }

    await sharp(tempPath)
      .resize(512, 512, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90, progressive: true })
      .toFile(outputPath);

    if (tempPath !== outputPath) {
      fs.unlinkSync(tempPath);
    }

    req.file.path = outputPath;
    req.file.filename = path.basename(outputPath);
    next();
  } catch (error) {
    console.error('店鋪 Logo 處理錯誤:', error);
    res.status(500).json({
      success: false,
      message: 'Logo 處理失敗',
      error: error.message,
    });
  }
};

/** 店鋪公開頁 Banner（寬圖，最長邊 1920px） */
const storeBannerUpload = createUploadConfig('stores', 'store-banner');
const processStoreBanner = async (req, res, next) => {
  try {
    if (!req.file) return next();

    const inputPath = req.file.path;
    const inputExt = path.extname(inputPath).toLowerCase();
    const outputPath = inputPath.replace(/\.[^/.]+$/, '.jpg');

    let tempPath = inputPath;
    if (inputExt === '.jpg' || inputExt === '.jpeg') {
      tempPath = inputPath.replace(/\.(jpg|jpeg)$/i, '_temp.jpg');
      fs.renameSync(inputPath, tempPath);
    }

    await sharp(tempPath)
      .resize(1920, 1080, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 88, progressive: true })
      .toFile(outputPath);

    if (tempPath !== outputPath) {
      fs.unlinkSync(tempPath);
    }

    req.file.path = outputPath;
    req.file.filename = path.basename(outputPath);
    next();
  } catch (error) {
    console.error('店鋪 Banner 處理錯誤:', error);
    res.status(500).json({
      success: false,
      message: 'Banner 處理失敗',
      error: error.message,
    });
  }
};

// 場地上傳配置 (1920x1280)
const courtUpload = createUploadConfig('courts', 'court');
const processCourtImage = processImage(1920, 1280);

// 活動上傳配置（保留原始比例，不裁切；限制最大寬度避免過大檔案）
const activityUpload = createUploadConfig('activities', 'activity');
const processActivityImage = async (req, res, next) => {
  try {
    if (!req.file) return next();

    const inputPath = req.file.path;
    const inputExt = path.extname(inputPath).toLowerCase();
    const outputPath = inputPath.replace(/\.[^/.]+$/, '.jpg');
    const dir = path.dirname(outputPath);
    const base = path.basename(outputPath);
    const thumbPath = path.join(dir, `thumb-${base}`);

    let tempPath = inputPath;
    if (inputExt === '.jpg' || inputExt === '.jpeg') {
      tempPath = inputPath.replace(/\.(jpg|jpeg)$/i, '_temp.jpg');
      fs.renameSync(inputPath, tempPath);
    }

    // 1) 產出「原圖優化版」（保留比例，不放大，控制最大寬度）
    await sharp(tempPath)
      .resize({
        width: 1600, // 控制最大寬度，降低體積
        withoutEnlargement: true,
        fit: 'inside'
      })
      .jpeg({
        quality: 80,
        progressive: true
      })
      .toFile(outputPath);

    // 2) 產出「縮略圖」（列表/卡片顯示，裁切成固定比例）
    await sharp(tempPath)
      .resize(800, 600, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({
        quality: 80,
        progressive: true
      })
      .toFile(thumbPath);

    if (tempPath !== outputPath) {
      fs.unlinkSync(tempPath);
    }

    req.file.path = outputPath;
    req.file.filename = path.basename(outputPath);
    // 將生成的兩個路徑提供給路由層
    req.activityImages = {
      fullFilename: path.basename(outputPath),
      fullPath: outputPath,
      thumbFilename: path.basename(thumbPath),
      thumbPath
    };

    next();
  } catch (error) {
    console.error('圖片處理錯誤:', error);
    res.status(500).json({
      success: false,
      message: '圖片處理失敗',
      error: error.message
    });
  }
};

// Vlog 上傳配置（保留原始比例，不裁切；限制最大寬度避免過大檔案）
const vlogUpload = createUploadConfig('vlogs', 'vlog');
const processVlogImage = async (req, res, next) => {
  try {
    if (!req.file) return next();

    const inputPath = req.file.path;
    const inputExt = path.extname(inputPath).toLowerCase();
    const outputPath = inputPath.replace(/\.[^/.]+$/, '.jpg');

    let tempPath = inputPath;
    if (inputExt === '.jpg' || inputExt === '.jpeg') {
      tempPath = inputPath.replace(/\.(jpg|jpeg)$/i, '_temp.jpg');
      fs.renameSync(inputPath, tempPath);
    }

    await sharp(tempPath)
      .resize({ width: 1600, withoutEnlargement: true })
      .jpeg({ quality: 85, progressive: true })
      .toFile(outputPath);

    if (tempPath !== outputPath) {
      fs.unlinkSync(tempPath);
    }

    req.file.path = outputPath;
    req.file.filename = path.basename(outputPath);
    next();
  } catch (error) {
    console.error('Vlog 圖片處理錯誤:', error);
    res.status(500).json({
      success: false,
      message: '圖片處理失敗',
      error: error.message
    });
  }
};

// 刪除文件的中間件
const deleteFile = async (filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.error('刪除文件錯誤:', error);
  }
};

/** 會計單據上傳（保留原副檔名，最大 8MB） */
const receiptStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    const uploadDir = path.join(__dirname, '../../uploads/receipts');
    ensureUploadDir(uploadDir);
    cb(null, uploadDir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const receiptUpload = multer({
  storage: receiptStorage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const ok = /^image\/(jpeg|png|gif|webp)$/i.test(file.mimetype);
    if (ok) return cb(null, true);
    cb(new Error('僅支援 JPEG、PNG、GIF、WebP 圖片'));
  },
});

module.exports = {
  // 店鋪 Logo
  storeLogoUpload,
  processStoreLogo,

  // 店鋪 Banner／Gallery（共用壓縮）
  storeBannerUpload,
  processStoreBanner,

  // 場地上傳
  courtUpload,
  processCourtImage,
  
  // 活動上傳
  activityUpload,
  processActivityImage,

  // Vlog 上傳
  vlogUpload,
  processVlogImage,

  // 會計單據
  receiptUpload,
  
  // 通用功能
  createUploadConfig,
  processImage,
  deleteFile,
  ensureUploadDir
};
